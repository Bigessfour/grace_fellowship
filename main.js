(function () {
  "use strict";

  var FACEBOOK_HOSTS = {
    "facebook.com": true,
    "m.facebook.com": true,
    "web.facebook.com": true,
    "fb.watch": true
  };

  var navToggle = document.querySelector("[data-nav-toggle]");
  var navList = document.querySelector("[data-nav]");
  if (navToggle && navList) {
    navToggle.addEventListener("click", function () {
      var open = navList.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && navList.classList.contains("is-open")) {
        navList.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.focus();
      }
    });
  }

  var year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());

  var page = document.body.getAttribute("data-page");
  if (page === "post") {
    loadSermons().then(function (published) {
      renderPost(published, "");
    }).catch(function () {
      renderPost([], "The sermon list could not be loaded. Sign-in still works.");
    });
  } else if (page === "home" || page === "sermons" || page === "sermon") {
    loadSermons().then(function (published) {
      if (page === "home") renderHome(published);
      if (page === "sermons") renderArchive(published);
      if (page === "sermon") renderSermon(published);
    }).catch(function () {
      var slot = document.querySelector("[data-sermons]");
      if (slot) {
        slot.innerHTML = '<p class="empty">The sermon list could not be loaded.</p>';
      }
    });
  }

  function loadSermons() {
    return fetch("sermons.json", { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("missing sermons.json");
      return response.json();
    }).then(function (data) {
      var list = Array.isArray(data.sermons) ? data.sermons : [];
      return list.filter(isSermon).sort(byDateDesc);
    });
  }

  function isSermon(item) {
    return item && typeof item.id === "string" && typeof item.title === "string" && typeof item.date === "string";
  }

  function byDateDesc(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.title === b.title) return 0;
    return a.title < b.title ? 1 : -1;
  }

  function renderHome(sermons) {
    var slot = document.querySelector("[data-sermons]");
    if (!slot) return;
    if (!sermons.length) {
      slot.classList.remove("sermon-grid");
      slot.innerHTML = '<div class="empty"><p>No sermon is on the site yet. When Pastor Shannon uploads one, it plays here.</p><p><a href="sermons.html">Sermon library</a></p></div>';
      return;
    }
    slot.classList.add("sermon-grid");
    slot.innerHTML = sermonCard(sermons[0]);
  }

  function renderArchive(sermons) {
    var slot = document.querySelector("[data-sermons]");
    var search = document.querySelector("[data-search]");
    var count = document.querySelector("[data-count]");
    if (!slot) return;

    function draw() {
      var query = search ? search.value.trim().toLowerCase() : "";
      var shown = sermons.filter(function (sermon) {
        if (!query) return true;
        return haystack(sermon).indexOf(query) !== -1;
      });
      if (count) {
        count.textContent = shown.length === 1 ? "1 sermon" : shown.length + " sermons";
      }
      if (!sermons.length) {
        slot.classList.remove("sermon-grid");
        slot.innerHTML = '<p class="empty">The library is empty. Sermons show up here after Pastor Shannon uploads the video.</p>';
        return;
      }
      if (!shown.length) {
        slot.classList.remove("sermon-grid");
        slot.innerHTML = '<p class="empty">No sermon matches that search.</p>';
        return;
      }
      slot.classList.add("sermon-grid");
      slot.innerHTML = shown.map(sermonCard).join("");
    }

    if (search) search.addEventListener("input", draw);
    draw();
  }

  function renderSermon(sermons) {
    var slot = document.querySelector("[data-sermons]");
    if (!slot) return;
    var params = new URLSearchParams(window.location.search);
    var id = params.get("id");
    var sermon = sermons.filter(function (item) { return item.id === id; })[0];
    if (!sermon) {
      slot.innerHTML = '<p class="empty">That sermon is not in the library. <a href="sermons.html">Browse past sermons</a>.</p>';
      return;
    }
    document.title = sermon.title + " | Grace Fellowship Church";
    var heading = document.querySelector("[data-sermon-title]");
    if (heading) heading.textContent = sermon.title;
    slot.innerHTML = sermonDetail(sermon);
  }

  function renderPost(published, catalogNote) {
    var loginPanel = document.querySelector("[data-login]");
    var loginForm = document.querySelector("[data-login-form]");
    var newPasswordForm = document.querySelector("[data-new-password]");
    var uploadPanel = document.querySelector("[data-upload]");
    var uploadForm = document.querySelector("[data-upload-form]");
    var loginError = document.querySelector("[data-login-error]");
    var error = document.querySelector("[data-error]");
    var progress = document.querySelector("[data-progress]");
    var publishedSlot = document.querySelector("[data-published]");
    var userLabel = document.querySelector("[data-user]");
    var logout = document.querySelector("[data-logout]");
    if (!loginForm || !uploadForm) return;

    var sermons = published.slice();
    var challenge = null;
    paintPublished();
    showSession(currentToken());

    loginForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var config = gfConfig();
      if (!config.clientId || !config.apiBase) {
        setLoginError("Upload is not connected to AWS yet.");
        return;
      }
      var data = new FormData(loginForm);
      setLoginError("");
      cognito("AWSCognitoIdentityProviderService.InitiateAuth", {
        AuthFlow: "USER_PASSWORD_AUTH",
        ClientId: config.clientId,
        AuthParameters: {
          USERNAME: String(data.get("username") || "").trim(),
          PASSWORD: String(data.get("password") || "")
        }
      }).then(function (result) {
        if (result.ChallengeName === "NEW_PASSWORD_REQUIRED") {
          challenge = result;
          newPasswordForm.hidden = false;
          loginForm.hidden = true;
          return;
        }
        storeToken(result.AuthenticationResult);
        showSession(result.AuthenticationResult.IdToken);
      }).catch(function () {
        setLoginError("That sign-in did not work.");
      });
    });

    newPasswordForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var config = gfConfig();
      var data = new FormData(newPasswordForm);
      var next = String(data.get("newPassword") || "");
      var again = String(data.get("confirmPassword") || "");
      if (next.length < 12) {
        setLoginError("Use at least 12 characters, with an uppercase letter, a lowercase letter, and a number.");
        return;
      }
      if (next !== again) {
        setLoginError("The two passwords do not match.");
        return;
      }
      setLoginError("");
      cognito("AWSCognitoIdentityProviderService.RespondToAuthChallenge", {
        ChallengeName: "NEW_PASSWORD_REQUIRED",
        ClientId: config.clientId,
        Session: challenge && challenge.Session,
        ChallengeResponses: {
          USERNAME: String(new FormData(loginForm).get("username") || "").trim(),
          NEW_PASSWORD: next
        }
      }).then(function (result) {
        storeToken(result.AuthenticationResult);
        challenge = null;
        showSession(result.AuthenticationResult.IdToken);
      }).catch(function () {
        setLoginError("The new password was not accepted.");
      });
    });

    if (logout) {
      logout.addEventListener("click", function () {
        sessionStorage.removeItem("gf.idToken");
        sessionStorage.removeItem("gf.refreshToken");
        sessionStorage.removeItem("gf.username");
        showSession("");
      });
    }

    uploadForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(uploadForm);
      var title = String(data.get("title") || "").trim();
      var date = String(data.get("date") || "").trim();
      var update = String(data.get("update") || "").trim();
      var scripture = String(data.get("scripture") || "").trim();
      var speaker = String(data.get("speaker") || "").trim() || "Shannon O'Bryan";
      var file = uploadForm.querySelector("[name=video]").files[0];
      var videoType = file ? videoContentType(file) : "";
      var message = "";
      if (!title) message = "Add a title.";
      else if (title.length > 140 || scripture.length > 80) message = "Shorten the title or scripture and try again.";
      else if (!validDate(date)) message = "Choose the sermon date.";
      else if (!update) message = "Write the weekly update.";
      else if (update.length > 8000) message = "Shorten the weekly update and try again.";
      else if (!file || !videoType) message = "Choose an MP4 or WebM video.";
      else if (file.size > 2 * 1024 * 1024 * 1024) message = "The video is over 2 GB. Export a smaller MP4 and try again.";
      if (message) {
        setError(message);
        return;
      }
      setError("");
      var button = uploadForm.querySelector("[type=submit]");
      button.disabled = true;
      showProgress(2);
      var created = null;
      var completed = false;
      api("/sermons", {
        title: title,
        date: date,
        update: update,
        scripture: scripture,
        speaker: speaker,
        videoContentType: videoType,
        videoSize: file.size
      }).then(function (payload) {
        created = payload;
        return uploadAllParts(file, created, function (ratio) {
          showProgress(5 + ratio * 78);
        });
      }).then(function (parts) {
        return api("/sermons/" + encodeURIComponent(created.id) + "/complete", {
          uploadId: created.uploadId,
          videoKey: created.videoKey,
          videoSize: file.size,
          parts: parts
        });
      }).then(function () {
        completed = true;
        showProgress(86);
        return makePoster(file, title, formatDate(date));
      }).then(function (poster) {
        return api("/sermons/" + encodeURIComponent(created.id) + "/poster", {
          posterKey: created.posterKey,
          contentLength: poster.size
        }).then(function (signed) {
          showProgress(90);
          return putFile(signed.posterUploadUrl, poster, "image/jpeg");
        });
      }).then(function () {
        showProgress(94);
        return api("/sermons/" + encodeURIComponent(created.id) + "/publish", {
          title: title,
          date: date,
          update: update,
          scripture: scripture,
          speaker: speaker,
          videoKey: created.videoKey,
          posterKey: created.posterKey
        });
      }).then(function () {
        showProgress(100);
        window.location.href = "sermon.html?id=" + encodeURIComponent(created.id);
      }).catch(function (err) {
        var aborting = created && created.uploadId && !completed
          ? api("/sermons/" + encodeURIComponent(created.id) + "/abort", {
            uploadId: created.uploadId,
            videoKey: created.videoKey
          }).catch(function () { return null; })
          : Promise.resolve();
        aborting.then(function () {
          button.disabled = false;
          if (progress) progress.hidden = true;
          setError(err && err.message ? err.message : "The upload did not finish.");
        });
      });
    });

    if (publishedSlot) {
      publishedSlot.addEventListener("click", function (event) {
        var button = event.target;
        while (button && button !== publishedSlot && !(button.getAttribute && button.getAttribute("data-remove"))) {
          button = button.parentNode;
        }
        if (!button || button === publishedSlot) return;
        var id = button.getAttribute("data-remove");
        var sermon = sermons.filter(function (item) { return item.id === id; })[0];
        var label = sermon ? sermon.title : "this sermon";
        if (!window.confirm('Remove "' + label + '" from the library? The video will leave the website.')) return;
        button.disabled = true;
        api("/sermons/" + encodeURIComponent(id) + "/remove", {}).then(function () {
          sermons = sermons.filter(function (item) { return item.id !== id; });
          paintPublished();
        }).catch(function (err) {
          button.disabled = false;
          setError(err && err.message ? err.message : "The sermon could not be removed.");
        });
      });
    }

    function showSession(token) {
      var signedIn = Boolean(token);
      loginPanel.hidden = signedIn;
      uploadPanel.hidden = !signedIn;
      if (signedIn && userLabel) userLabel.textContent = sessionStorage.getItem("gf.username") || "Shannon";
    }

    function paintPublished() {
      if (!publishedSlot) return;
      if (catalogNote) {
        publishedSlot.classList.remove("sermon-grid");
        publishedSlot.innerHTML = '<p class="help">' + escapeHtml(catalogNote) + '</p>';
        return;
      }
      if (!sermons.length) {
        publishedSlot.classList.remove("sermon-grid");
        publishedSlot.innerHTML = "<p class=\"help\">Nothing is published yet.</p>";
        return;
      }
      publishedSlot.classList.add("sermon-grid");
      publishedSlot.innerHTML = sermons.map(function (sermon) {
        return sermonCard(sermon, { remove: true });
      }).join("");
    }

    function setLoginError(message) {
      if (loginError) loginError.textContent = message;
    }

    function setError(message) {
      if (error) error.textContent = message;
    }

    function showProgress(value) {
      if (!progress) return;
      progress.hidden = false;
      progress.value = value;
    }
  }

  function sermonCard(sermon, options) {
    var remove = options && options.remove
      ? '<p class="sermon-actions"><button class="btn sermon-remove" type="button" data-remove="' + escapeHtml(sermon.id) + '">Remove from library</button></p>'
      : "";
    var note = sermon.update
      ? escapeHtml(excerpt(sermon.update))
      : "The weekly note is blank until Pastor Shannon writes it.";
    return '<article class="sermon-card">' + sermonPlayer(sermon) + '<div class="sermon-plate"><p class="meta">' + escapeHtml(formatDate(sermon.date)) + '</p><h3><a href="sermon.html?id=' + encodeURIComponent(sermon.id) + '">' + escapeHtml(sermon.title) + '</a></h3><p class="excerpt">' + note + '</p></div>' + remove + '</article>';
  }

  function sermonDetail(sermon) {
    var scripture = sermon.scripture ? '<p class="meta">' + escapeHtml(sermon.scripture) + '</p>' : "";
    var note = sermon.update
      ? formatUpdate(sermon.update)
      : '<p class="help">The weekly note is blank. This is where Pastor Shannon writes the note for this week.</p>';
    return '<p class="meta">' + escapeHtml(formatDate(sermon.date)) + ' · ' + escapeHtml(sermon.speaker || "Shannon O'Bryan") + '</p>' + scripture + '<div class="sermon-player">' + sermonPlayer(sermon, { embed: true }) + '</div>' + note;
  }

  function sermonPlayer(sermon, options) {
    var video = safeMedia(sermon.video, "videos");
    var poster = safeMedia(sermon.poster, "posters");
    if (video) {
      var type = /\.webm$/i.test(video) ? "video/webm" : "video/mp4";
      return '<video controls playsinline preload="metadata"' + (poster ? ' poster="' + escapeHtml(poster) + '"' : '') + '><source src="' + escapeHtml(video) + '" type="' + type + '"></video>';
    }
    var youtube = youtubeId(sermon.youtubeUrl);
    if (youtube && options && options.embed) {
      return '<iframe class="youtube-frame" src="https://www.youtube-nocookie.com/embed/' + youtube + '" title="' + escapeHtml(sermon.title) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>';
    }
    if (youtube) {
      return '<a href="sermon.html?id=' + encodeURIComponent(sermon.id) + '"><img src="https://i.ytimg.com/vi/' + youtube + '/hqdefault.jpg" alt=""></a>';
    }
    var facebook = parseFacebookUrl(sermon.facebookUrl);
    if (facebook) return '<p><a href="' + escapeHtml(facebook) + '">This older sermon is still on Facebook.</a></p>';
    if (poster) return '<img src="' + escapeHtml(poster) + '" alt="">';
    return '<p class="waiting">The video file is not on the site yet.</p>';
  }

  function youtubeId(value) {
    var url;
    try {
      url = new URL(String(value).trim());
    } catch (err) {
      return "";
    }
    if (url.protocol !== "https:") return "";
    var host = url.hostname.toLowerCase();
    if (host.indexOf("www.") === 0) host = host.slice(4);
    var id = "";
    if (host === "youtu.be") id = url.pathname.slice(1);
    else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
      else if (url.pathname.indexOf("/embed/") === 0) id = url.pathname.slice(7);
      else if (url.pathname.indexOf("/shorts/") === 0) id = url.pathname.slice(8);
    } else {
      return "";
    }
    id = id.split(/[?&#/]/)[0];
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  }

  function safeMedia(value, folder) {
    var path = String(value || "");
    var pattern = folder === "videos"
      ? /^videos\/[a-z0-9][a-z0-9._-]*\.(mp4|webm)$/i
      : /^posters\/[a-z0-9][a-z0-9._-]*\.jpe?g$/i;
    return pattern.test(path) ? path : "";
  }

  function gfConfig() {
    return window.GF_CONFIG || {};
  }

  function currentToken() {
    var token = sessionStorage.getItem("gf.idToken") || "";
    if (!token || tokenExpired(token)) return "";
    return token;
  }

  function tokenExpired(token) {
    try {
      var payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return !payload.exp || payload.exp * 1000 < Date.now() + 60000;
    } catch (err) {
      return true;
    }
  }

  function storeToken(result) {
    if (!result || !result.IdToken) return;
    sessionStorage.setItem("gf.idToken", result.IdToken);
    if (result.RefreshToken) sessionStorage.setItem("gf.refreshToken", result.RefreshToken);
    var name = "";
    try {
      var payload = JSON.parse(atob(result.IdToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      name = payload["cognito:username"] || payload.username || "";
    } catch (err) {
      name = "";
    }
    if (name) sessionStorage.setItem("gf.username", name);
  }

  function freshToken() {
    var token = currentToken();
    if (token) return Promise.resolve(token);
    var refresh = sessionStorage.getItem("gf.refreshToken") || "";
    var config = gfConfig();
    if (!refresh || !config.clientId) return Promise.resolve("");
    return cognito("AWSCognitoIdentityProviderService.InitiateAuth", {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: config.clientId,
      AuthParameters: { REFRESH_TOKEN: refresh }
    }).then(function (result) {
      storeToken(result.AuthenticationResult);
      return result.AuthenticationResult && result.AuthenticationResult.IdToken || "";
    }).catch(function () {
      sessionStorage.removeItem("gf.idToken");
      sessionStorage.removeItem("gf.refreshToken");
      return "";
    });
  }

  function cognito(target, body) {
    var config = gfConfig();
    return fetch("https://cognito-idp." + config.region + ".amazonaws.com/", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": target
      },
      body: JSON.stringify(body)
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error(data.message || data.__type || "Sign-in failed.");
        return data;
      });
    });
  }

  function api(path, body) {
    var base = String(gfConfig().apiBase || "").replace(/\/$/, "");
    function send(token, retry) {
      return fetch(base + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token
        },
        body: JSON.stringify(body || {})
      }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (response.status === 401 && retry) {
            sessionStorage.removeItem("gf.idToken");
            return freshToken().then(function (next) {
              if (!next) throw new Error("Sign in again.");
              return send(next, false);
            });
          }
          if (response.status === 401) throw new Error("Sign in again.");
          if (!response.ok) throw new Error(data.error || "The upload service rejected that sermon.");
          return data;
        });
      });
    }
    return freshToken().then(function (token) {
      if (!token) throw new Error("Sign in again.");
      return send(token, true);
    });
  }

  function putFile(url, file, type, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      if (type) xhr.setRequestHeader("Content-Type", type);
      if (onProgress) {
        xhr.upload.onprogress = function (event) {
          if (event.lengthComputable) onProgress(event.loaded / event.total);
        };
      }
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr);
        else reject(new Error("The file upload was rejected (" + xhr.status + ")."));
      };
      xhr.onerror = function () { reject(new Error("The file upload failed.")); };
      xhr.send(file);
    });
  }

  function uploadAllParts(file, created, onProgress) {
    var etags = [];
    var sent = 0;
    function batch(startNumber) {
      var numbers = [];
      var n;
      for (n = startNumber; n < startNumber + 8 && n <= created.partCount; n += 1) numbers.push(n);
      return api("/sermons/" + encodeURIComponent(created.id) + "/parts", {
        uploadId: created.uploadId,
        videoKey: created.videoKey,
        videoSize: file.size,
        partNumbers: numbers
      }).then(function (payload) {
        var chain = Promise.resolve();
        (payload.parts || []).forEach(function (part) {
          chain = chain.then(function () {
            var start = (part.partNumber - 1) * created.partSize;
            var blob = file.slice(start, start + part.contentLength);
            return putFile(part.url, blob, "", function (ratio) {
              if (onProgress) onProgress((sent + ratio * blob.size) / file.size);
            }).then(function (xhr) {
              var etag = xhr.getResponseHeader("ETag");
              if (!etag) throw new Error("The upload service did not confirm that piece of the video.");
              sent += blob.size;
              etags.push({ partNumber: part.partNumber, etag: etag });
            });
          });
        });
        return chain;
      }).then(function () {
        if (startNumber + 8 <= created.partCount) return batch(startNumber + 8);
        return etags;
      });
    }
    return batch(1);
  }

  function videoContentType(file) {
    if (file.type === "video/mp4" || /\.mp4$/i.test(file.name)) return "video/mp4";
    if (file.type === "video/webm" || /\.webm$/i.test(file.name)) return "video/webm";
    return "";
  }

  function makePoster(file, title, dateLabel) {
    return new Promise(function (resolve) {
      var video = document.createElement("video");
      var url = URL.createObjectURL(file);
      var settled = false;
      function finish(blob) {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(blob);
      }
      var timer = setTimeout(function () {
        titleCard(title, dateLabel).then(finish);
      }, 8000);
      video.preload = "auto";
      video.muted = true;
      video.playsInline = true;
      video.src = url;
      video.addEventListener("error", function () {
        clearTimeout(timer);
        titleCard(title, dateLabel).then(finish);
      });
      video.addEventListener("loadeddata", function () {
        var mark = 0.2;
        if (video.duration && isFinite(video.duration)) mark = Math.min(1, Math.max(0.1, video.duration * 0.08));
        try { video.currentTime = mark; } catch (err) {
          clearTimeout(timer);
          titleCard(title, dateLabel).then(finish);
        }
      });
      video.addEventListener("seeked", function () {
        clearTimeout(timer);
        paintCard(video, title, dateLabel).then(finish).catch(function () {
          titleCard(title, dateLabel).then(finish);
        });
      });
    });
  }

  function paintCard(video, title, dateLabel) {
    var canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    var ctx = canvas.getContext("2d");
    var vw = video.videoWidth || 1280;
    var vh = video.videoHeight || 720;
    var scale = Math.max(1280 / vw, 548 / vh);
    var width = vw * scale;
    var height = vh * scale;
    ctx.drawImage(video, (1280 - width) / 2, (548 - height) / 2, width, height);
    return stampCard(canvas, title, dateLabel);
  }

  function titleCard(title, dateLabel) {
    var canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#3c2c24";
    ctx.fillRect(0, 0, 1280, 720);
    return stampCard(canvas, title, dateLabel);
  }

  function stampCard(canvas, title, dateLabel) {
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#2fbfd4";
    ctx.fillRect(0, 548, 1280, 8);
    ctx.fillStyle = "#3c2c24";
    ctx.fillRect(0, 556, 1280, 164);
    ctx.fillStyle = "#f4efe6";
    ctx.font = "600 52px Georgia, serif";
    ctx.fillText(String(title).slice(0, 36), 48, 640);
    ctx.font = "28px Georgia, serif";
    ctx.fillStyle = "#e2d5c6";
    ctx.fillText(String(dateLabel), 48, 690);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("poster"));
      }, "image/jpeg", 0.86);
    });
  }

  function parseFacebookUrl(value) {
    var url;
    try {
      url = new URL(String(value).trim());
    } catch (err) {
      return "";
    }
    if (url.protocol !== "https:") return "";
    var host = url.hostname.toLowerCase();
    if (host.indexOf("www.") === 0) host = host.slice(4);
    if (!FACEBOOK_HOSTS[host]) return "";
    return url.toString();
  }

  function validDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var parts = iso.split("-");
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function formatDate(iso) {
    var parts = iso.split("-");
    if (parts.length !== 3) return iso;
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    }).format(date);
  }

  function excerpt(text) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (clean.length <= 220) return clean;
    return clean.slice(0, 220).replace(/\s+\S*$/, "") + "…";
  }

  function formatUpdate(text) {
    var blocks = String(text || "").split(/\n{2,}/).map(function (block) {
      return block.trim();
    }).filter(Boolean);
    if (!blocks.length) return "";
    return blocks.map(function (block) {
      return "<p>" + escapeHtml(block).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function haystack(sermon) {
    return [sermon.title, sermon.date, sermon.update, sermon.scripture, sermon.speaker].join(" ").toLowerCase();
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
})();
