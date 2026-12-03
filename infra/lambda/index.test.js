"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { S3Client, PutObjectCommand, UploadPartCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const upload = require("./index.js");

const TEST_CREDENTIALS = {
  accessKeyId: "TESTKEY",
  secretAccessKey: "test-secret"
};

test("validDate accepts a real calendar day and rejects overflow", function () {
  assert.equal(upload.validDate("2026-12-07"), true);
  assert.equal(upload.validDate("2024-02-29"), true);
  assert.equal(upload.validDate("2026-02-29"), false);
  assert.equal(upload.validDate("2026-13-40"), false);
  assert.equal(upload.validDate("2026-12-7"), false);
});

test("safeKey keeps the folder, id, and extension together", function () {
  assert.equal(upload.safeKey("videos/abc.mp4", "videos", "abc"), "videos/abc.mp4");
  assert.equal(upload.safeKey("videos/abc.webm", "videos", "abc"), "videos/abc.webm");
  assert.equal(upload.safeKey("videos/abc.jpg", "videos", "abc"), "");
  assert.equal(upload.safeKey("posters/abc.jpg", "posters", "abc"), "posters/abc.jpg");
  assert.equal(upload.safeKey("posters/abc.mp4", "posters", "abc"), "");
  assert.equal(upload.safeKey("videos/other.mp4", "videos", "abc"), "");
  assert.equal(upload.safeKey("../videos/abc.mp4", "videos", "abc"), "");
  assert.equal(upload.safeKey("videos/abc.mp4/extra", "videos", "abc"), "");
});

test("groupList reads the claim shapes API Gateway sends", function () {
  assert.deepEqual(upload.groupList(["pastors"]), ["pastors"]);
  assert.deepEqual(upload.groupList('["pastors"]'), ["pastors"]);
  assert.deepEqual(upload.groupList("pastors"), ["pastors"]);
  assert.deepEqual(upload.groupList("pastors, staff"), ["pastors", "staff"]);
  assert.deepEqual(upload.groupList(""), []);
  assert.deepEqual(upload.groupList("[not json"), []);
});

test("makeId stays inside the route pattern and avoids collisions", function () {
  const first = upload.makeId("2026-12-07", "Grace upon grace", []);
  assert.equal(first, "2026-12-07-grace-upon-grace");
  assert.match(first, /^[a-z0-9][a-z0-9-]{0,80}$/);
  const second = upload.makeId("2026-12-07", "Grace upon grace", [{ id: first }]);
  assert.equal(second, "2026-12-07-grace-upon-grace-2");
  assert.equal(upload.slug("O'Bryan’s sermon"), "obryans-sermon");
});

test("compareSermons returns zero when date and title match", function () {
  const sermon = { date: "2026-12-07", title: "Grace" };
  assert.equal(upload.compareSermons(sermon, { date: "2026-12-07", title: "Grace" }), 0);
  assert.ok(upload.compareSermons(sermon, { date: "2026-12-06", title: "Grace" }) < 0);
  const sameDay = [sermon, { date: "2026-12-07", title: "Grace" }];
  assert.doesNotThrow(function () { sameDay.sort(upload.compareSermons); });
});

test("part sizes cover the file and stay within the 2 GB cap", function () {
  assert.equal(upload.partCountFor(1), 1);
  assert.equal(upload.partLength(1, 1), 1);
  assert.equal(upload.partCountFor(upload.PART_SIZE + 1), 2);
  assert.equal(upload.partLength(upload.PART_SIZE + 1, 2), 1);
  assert.equal(upload.partLength(100, 2), 0);
  assert.equal(upload.readSize(upload.MAX_VIDEO, upload.MAX_VIDEO), upload.MAX_VIDEO);
  assert.equal(upload.readSize(upload.MAX_VIDEO + 1, upload.MAX_VIDEO), 0);
  assert.equal(upload.readSize(1.5, upload.MAX_VIDEO), 0);
});

test("upload ids and part etags are constrained", function () {
  assert.equal(upload.cleanEtag("abc"), '"abc"');
  assert.equal(upload.cleanEtag('"abc"'), '"abc"');
  assert.equal(upload.cleanEtag("abc-2"), '"abc-2"');
  assert.equal(upload.cleanEtag("not an etag"), "");
  assert.equal(upload.cleanUploadId("abc/DEF+12="), "abc/DEF+12=");
  assert.equal(upload.cleanUploadId("has space"), "");
});

test("presigned uploads sign content-length and leave cache-control and content-type unsigned", async function () {
  const client = new S3Client({ region: "us-east-2", credentials: TEST_CREDENTIALS });
  const poster = upload.posterObjectInput("example-bucket", "posters/2026-12-07-grace.jpg", 1200);
  const posterUrl = await getSignedUrl(client, new PutObjectCommand(poster), { expiresIn: 600 });
  const posterSigned = new URL(posterUrl).searchParams.get("X-Amz-SignedHeaders");
  assert.equal(Object.hasOwn(poster, "CacheControl"), false);
  assert.equal(posterSigned.includes("cache-control"), false);
  assert.equal(posterSigned.includes("content-type"), false);
  assert.equal(posterSigned.includes("content-length"), true);

  const part = upload.partObjectInput("example-bucket", "videos/2026-12-07-grace.mp4", "upload-id", 1, upload.PART_SIZE);
  const partUrl = await getSignedUrl(client, new UploadPartCommand(part), { expiresIn: 600 });
  const partSigned = new URL(partUrl).searchParams.get("X-Amz-SignedHeaders");
  assert.equal(Object.hasOwn(part, "CacheControl"), false);
  assert.equal(partSigned.includes("cache-control"), false);
  assert.equal(partSigned.includes("content-length"), true);
});
