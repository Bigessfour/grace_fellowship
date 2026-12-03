"use strict";

const { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const s3 = new S3Client({});
const bucket = process.env.BUCKET;
const MAX_UPDATE = 8000;
const MAX_VIDEO = 2 * 1024 * 1024 * 1024;
const MAX_POSTER = 2 * 1024 * 1024;
const PART_SIZE = 16 * 1024 * 1024;
const PRESIGN_SECONDS = 3600;
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}$/;

async function handler(event) {
  try {
    const method = event.requestContext.http.method;
    const path = event.requestContext.http.path || "";
    if (method === "POST" && path === "/sermons") return await createUpload(event);
    const parts = path.match(/^\/sermons\/([a-z0-9][a-z0-9-]{0,80})\/parts$/);
    if (method === "POST" && parts) return await signParts(event, parts[1]);
    const complete = path.match(/^\/sermons\/([a-z0-9][a-z0-9-]{0,80})\/complete$/);
    if (method === "POST" && complete) return await completeUpload(event, complete[1]);
    const poster = path.match(/^\/sermons\/([a-z0-9][a-z0-9-]{0,80})\/poster$/);
    if (method === "POST" && poster) return await signPoster(event, poster[1]);
    const publish = path.match(/^\/sermons\/([a-z0-9][a-z0-9-]{0,80})\/publish$/);
    if (method === "POST" && publish) return await publishSermon(event, publish[1]);
    const remove = path.match(/^\/sermons\/([a-z0-9][a-z0-9-]{0,80})\/remove$/);
    if (method === "POST" && remove) return await removeSermon(event, remove[1]);
    const abort = path.match(/^\/sermons\/([a-z0-9][a-z0-9-]{0,80})\/abort$/);
    if (method === "POST" && abort) return await abortUpload(event, abort[1]);
    return json(404, { error: "Not found." });
  } catch (err) {
    console.error(err);
    return json(500, { error: "The upload service failed." });
  }
}

async function createUpload(event) {
  const denied = requirePastor(event);
  if (denied) return denied;
  const body = readBody(event);
  const details = readDetails(body);
  if (details.error) return json(400, { error: details.error });
  const videoSize = readSize(body.videoSize, MAX_VIDEO);
  if (!videoSize) return json(400, { error: "Choose a video that is 2 GB or smaller." });
  const videoContentType = body.videoContentType === "video/webm" ? "video/webm" : "video/mp4";
  const catalog = await readCatalog();
  const id = makeId(details.date, details.title, catalog.sermons);
  if (!id) return json(400, { error: "Use a shorter title and try again." });
  const ext = videoContentType === "video/webm" ? "webm" : "mp4";
  const videoKey = "videos/" + id + "." + ext;
  const posterKey = "posters/" + id + ".jpg";
  const created = await s3.send(new CreateMultipartUploadCommand({
    Bucket: bucket,
    Key: videoKey,
    ContentType: videoContentType
  }));
  return json(200, {
    id: id,
    videoKey: videoKey,
    posterKey: posterKey,
    uploadId: created.UploadId,
    partSize: PART_SIZE,
    partCount: partCountFor(videoSize),
    speaker: details.speaker,
    title: details.title,
    date: details.date,
    update: details.update,
    scripture: details.scripture
  });
}

async function signParts(event, id) {
  const denied = requirePastor(event);
  if (denied) return denied;
  const body = readBody(event);
  const videoKey = safeKey(body.videoKey, "videos", id);
  const uploadId = cleanUploadId(body.uploadId);
  const videoSize = readSize(body.videoSize, MAX_VIDEO);
  const partNumbers = Array.isArray(body.partNumbers) ? body.partNumbers : [];
  if (!videoKey || !uploadId || !videoSize || partNumbers.length < 1 || partNumbers.length > 8) {
    return json(400, { error: "The upload details are incomplete." });
  }
  const total = partCountFor(videoSize);
  const parts = [];
  for (let i = 0; i < partNumbers.length; i += 1) {
    const partNumber = partNumbers[i];
    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > total) {
      return json(400, { error: "That video part is not valid." });
    }
    const contentLength = partLength(videoSize, partNumber);
    const url = await getSignedUrl(s3, new UploadPartCommand(partObjectInput(bucket, videoKey, uploadId, partNumber, contentLength)), { expiresIn: PRESIGN_SECONDS });
    parts.push({ partNumber: partNumber, url: url, contentLength: contentLength });
  }
  return json(200, { parts: parts });
}

async function completeUpload(event, id) {
  const denied = requirePastor(event);
  if (denied) return denied;
  const body = readBody(event);
  const videoKey = safeKey(body.videoKey, "videos", id);
  const uploadId = cleanUploadId(body.uploadId);
  const videoSize = readSize(body.videoSize, MAX_VIDEO);
  const incoming = Array.isArray(body.parts) ? body.parts : [];
  if (!videoKey || !uploadId || !videoSize || incoming.length !== partCountFor(videoSize)) {
    return json(400, { error: "The video pieces are incomplete." });
  }
  const parts = [];
  const seen = {};
  for (let i = 0; i < incoming.length; i += 1) {
    const partNumber = incoming[i] && incoming[i].partNumber;
    const etag = cleanEtag(incoming[i] && incoming[i].etag);
    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > incoming.length || seen[partNumber] || !etag) {
      return json(400, { error: "The video pieces are incomplete." });
    }
    seen[partNumber] = true;
    parts.push({ PartNumber: partNumber, ETag: etag });
  }
  parts.sort(function (a, b) { return a.PartNumber - b.PartNumber; });
  try {
    await s3.send(new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: videoKey,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts }
    }));
  } catch (err) {
    if (err.name === "InvalidPart" || err.name === "InvalidPartOrder" || err.name === "NoSuchUpload") {
      return json(400, { error: "The video pieces could not be assembled. Try the upload again." });
    }
    throw err;
  }
  return json(200, { videoKey: videoKey });
}

async function signPoster(event, id) {
  const denied = requirePastor(event);
  if (denied) return denied;
  const body = readBody(event);
  const posterKey = safeKey(body.posterKey, "posters", id);
  const contentLength = readSize(body.contentLength, MAX_POSTER);
  if (!posterKey || !contentLength) return json(400, { error: "The sermon card image is missing." });
  const url = await getSignedUrl(s3, new PutObjectCommand(posterObjectInput(bucket, posterKey, contentLength)), { expiresIn: PRESIGN_SECONDS });
  return json(200, { posterUploadUrl: url });
}

async function publishSermon(event, id) {
  const denied = requirePastor(event);
  if (denied) return denied;
  const body = readBody(event);
  const details = readDetails(body);
  if (details.error) return json(400, { error: details.error });
  const videoKey = safeKey(body.videoKey, "videos", id);
  const posterKey = body.posterKey ? safeKey(body.posterKey, "posters", id) : "";
  if (!videoKey) return json(400, { error: "The sermon details are incomplete." });
  const video = await objectState(videoKey);
  if (video.missing) return json(400, { error: "The video did not finish uploading." });
  const sermon = {
    id: id,
    date: details.date,
    title: details.title,
    speaker: details.speaker,
    scripture: details.scripture,
    update: details.update,
    video: videoKey
  };
  if (posterKey) {
    const poster = await objectState(posterKey);
    if (!poster.missing) sermon.poster = posterKey;
  }
  return writeSermon(sermon);
}

async function removeSermon(event, id) {
  const denied = requirePastor(event);
  if (denied) return denied;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const catalog = await readCatalog();
    const sermon = catalog.sermons.filter(function (item) { return item && item.id === id; })[0];
    if (!sermon) return json(404, { error: "That sermon is not in the library." });
    const next = catalog.sermons.filter(function (item) { return !item || item.id !== id; });
    try {
      await writeCatalog(next, catalog.etag);
    } catch (err) {
      if (err.name !== "PreconditionFailed" || attempt === 1) throw err;
      continue;
    }
    const videoKey = safeKey(sermon.video, "videos", id);
    const posterKey = sermon.poster ? safeKey(sermon.poster, "posters", id) : "";
    if (videoKey) await deleteQuietly(videoKey);
    if (posterKey) await deleteQuietly(posterKey);
    return json(200, { removed: id });
  }
  return json(500, { error: "The sermon list was busy. Try again." });
}

async function abortUpload(event, id) {
  const denied = requirePastor(event);
  if (denied) return denied;
  const body = readBody(event);
  const videoKey = safeKey(body.videoKey, "videos", id);
  const uploadId = cleanUploadId(body.uploadId);
  if (!videoKey || !uploadId) return json(400, { error: "The upload details are incomplete." });
  try {
    await s3.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: videoKey, UploadId: uploadId }));
  } catch (err) {
    if (err.name !== "NoSuchUpload") throw err;
  }
  return json(200, { aborted: true });
}

async function writeSermon(sermon) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const catalog = await readCatalog();
    const next = catalog.sermons.filter(function (item) { return item.id !== sermon.id; });
    next.push(sermon);
    next.sort(compareSermons);
    try {
      await writeCatalog(next, catalog.etag);
      return json(200, { sermon: sermon });
    } catch (err) {
      if (err.name !== "PreconditionFailed" || attempt === 1) throw err;
    }
  }
  return json(500, { error: "The sermon list was busy. Try again." });
}

function requirePastor(event) {
  const claims = event.requestContext.authorizer && event.requestContext.authorizer.jwt
    ? event.requestContext.authorizer.jwt.claims || {}
    : {};
  const groups = groupList(claims["cognito:groups"]);
  if (groups.indexOf("pastors") === -1) return json(403, { error: "This account cannot upload sermons." });
  return null;
}

function groupList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  const text = String(raw);
  if (text.charAt(0) === "[") {
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch (err) {
      return [];
    }
  }
  return text.split(/[ ,]+/).filter(Boolean);
}

function readBody(event) {
  if (!event.body) return {};
  const text = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try { return JSON.parse(text); } catch (err) { return {}; }
}

function readDetails(body) {
  const title = field(body.title, 140);
  const date = field(body.date, 10);
  const update = field(body.update, MAX_UPDATE);
  const scripture = field(body.scripture, 80);
  const speaker = field(body.speaker, 80);
  if (title.tooLong || date.tooLong || update.tooLong || scripture.tooLong || speaker.tooLong) {
    return { error: "Shorten the title, note, or scripture and try again." };
  }
  if (!title.text) return { error: "Add a title." };
  if (!validDate(date.text)) return { error: "Choose the sermon date." };
  if (!update.text) return { error: "Write the weekly update." };
  return {
    title: title.text,
    date: date.text,
    update: update.text,
    scripture: scripture.text,
    speaker: speaker.text || "Shannon O'Bryan"
  };
}

function field(value, max) {
  const text = String(value == null ? "" : value).trim();
  return { text: text.length > max ? "" : text, tooLong: text.length > max };
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split("-").map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() === parts[1] - 1 && date.getUTCDate() === parts[2];
}

function readSize(value, max) {
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1 || size > max) return 0;
  return size;
}

function safeKey(value, folder, id) {
  const key = String(value || "");
  const match = key.match(/^(videos|posters)\/([a-z0-9][a-z0-9-]{0,80})\.(mp4|webm|jpg)$/);
  if (!match || match[1] !== folder || match[2] !== id) return "";
  if (folder === "videos" && match[3] === "jpg") return "";
  if (folder === "posters" && match[3] !== "jpg") return "";
  return key;
}

function posterObjectInput(bucketName, key, contentLength) {
  return {
    Bucket: bucketName,
    Key: key,
    ContentType: "image/jpeg",
    ContentLength: contentLength
  };
}

function partObjectInput(bucketName, key, uploadId, partNumber, contentLength) {
  return {
    Bucket: bucketName,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
    ContentLength: contentLength
  };
}

function partCountFor(videoSize) {
  return Math.ceil(videoSize / PART_SIZE);
}

function partLength(videoSize, partNumber) {
  const start = (partNumber - 1) * PART_SIZE;
  if (start < 0 || start >= videoSize) return 0;
  return Math.min(PART_SIZE, videoSize - start);
}

function cleanUploadId(value) {
  const text = String(value || "");
  if (!/^[\w+/=.-]{1,2048}$/.test(text)) return "";
  return text;
}

function cleanEtag(value) {
  const text = String(value || "").trim();
  if (!/^"?[A-Fa-f0-9]+(?:-\d+)?"?$/.test(text)) return "";
  return text.charAt(0) === '"' ? text : '"' + text + '"';
}

async function objectState(key) {
  try {
    const out = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { missing: !(out.ContentLength > 0) };
  } catch (err) {
    const code = err.$metadata && err.$metadata.httpStatusCode;
    if (err.name === "NotFound" || err.name === "NoSuchKey" || code === 404) return { missing: true };
    throw err;
  }
}

async function deleteQuietly(key) {
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    const code = err.$metadata && err.$metadata.httpStatusCode;
    if (err.name === "NotFound" || err.name === "NoSuchKey" || code === 404) return;
    throw err;
  }
}

async function readCatalog() {
  try {
    const out = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: "sermons.json" }));
    const text = await out.Body.transformToString();
    const data = JSON.parse(text);
    return { sermons: Array.isArray(data.sermons) ? data.sermons : [], etag: out.ETag };
  } catch (err) {
    if (err.name === "NoSuchKey" || (err.$metadata && err.$metadata.httpStatusCode === 404)) {
      return { sermons: [], etag: null };
    }
    throw err;
  }
}

async function writeCatalog(sermons, etag) {
  const input = {
    Bucket: bucket,
    Key: "sermons.json",
    Body: JSON.stringify({ sermons: sermons }, null, 2) + "\n",
    ContentType: "application/json",
    CacheControl: "public, max-age=30"
  };
  if (etag) input.IfMatch = etag;
  await s3.send(new PutObjectCommand(input));
}

function makeId(date, title, existing) {
  const base = date + "-" + slug(title);
  let id = base;
  let n = 2;
  const used = {};
  existing.forEach(function (sermon) { if (sermon && sermon.id) used[sermon.id] = true; });
  while (used[id] && n <= 50) {
    id = base + "-" + n;
    n += 1;
  }
  if (used[id] || !ID_PATTERN.test(id)) return "";
  return id;
}

function slug(title) {
  const value = String(title).toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return value.slice(0, 60) || "sermon";
}

function compareSermons(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const left = a.title || "";
  const right = b.title || "";
  if (left === right) return 0;
  return left < right ? 1 : -1;
}

function json(status, body) {
  return {
    statusCode: status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  };
}

module.exports = {
  handler: handler,
  groupList: groupList,
  safeKey: safeKey,
  validDate: validDate,
  makeId: makeId,
  slug: slug,
  partLength: partLength,
  partCountFor: partCountFor,
  compareSermons: compareSermons,
  cleanEtag: cleanEtag,
  cleanUploadId: cleanUploadId,
  readSize: readSize,
  posterObjectInput: posterObjectInput,
  partObjectInput: partObjectInput,
  PART_SIZE: PART_SIZE,
  MAX_VIDEO: MAX_VIDEO
};
