var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var ANNIVERSARY = "09282026";
var PHOTO_BASE_URL = "https://photos.sydneychrome.com";
var WORKER_VERSION = "gate-e47149f";
function json(value, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-worker-version": WORKER_VERSION,
      ...extraHeaders
    }
  });
}
__name(json, "json");
async function hmacSecret(secret) {
  const signingSecret = secret || `anniversary-signing-${ANNIVERSARY}`;
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(signingSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}
__name(hmacSecret, "hmacSecret");
async function sign(value, secret) {
  const key = await hmacSecret(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}
__name(sign, "sign");
async function verifySignedCookie(cookie, secret) {
  try {
    if (!cookie) return false;
    const separator = cookie.lastIndexOf(".");
    if (separator < 0) return false;
    const value = cookie.slice(0, separator);
    const signature = cookie.slice(separator + 1);
    if (value !== "anniversary-verified") return false;
    const key = await hmacSecret(secret);
    const bytes = Uint8Array.from(atob(signature), (character) => character.charCodeAt(0));
    return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(value));
  } catch {
    return false;
  }
}
__name(verifySignedCookie, "verifySignedCookie");
function sessionCookie(request, value) {
  const secure = new URL(request.url).protocol === "https:";
  return `love_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure ? "; Secure" : ""}`;
}
__name(sessionCookie, "sessionCookie");
function noStoreHeaders(extraHeaders = {}) {
  return {
    ...extraHeaders,
    "x-worker-version": WORKER_VERSION,
    "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
    "pragma": "no-cache"
  };
}
__name(noStoreHeaders, "noStoreHeaders");
async function getMetadata(env, origin) {
  const metadataResult = await env.shc_photos_metadata.prepare(
    "SELECT id, key, url, caption, date, createdAt, updatedAt FROM photos"
  ).all();
  const metadataByKey = new Map(
    (metadataResult.results || []).map((photo) => [photo.key, photo])
  );
  const imageKeys = [];
  let cursor;
  do {
    const listing = await env.PHOTOS_BUCKET.list({
      prefix: "images/",
      cursor,
      include: ["customMetadata"]
    });
    for (const object of listing.objects) {
      if (/\.(jpe?g|png|webp)$/i.test(object.key)) imageKeys.push(object);
    }
    cursor = listing.truncated ? listing.cursor : void 0;
  } while (cursor);
  imageKeys.sort((a, b) => b.uploaded - a.uploaded);
  return imageKeys.map((object, index) => {
    const key = object.key;
    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    const metadata = metadataByKey.get(key);
    const filename = key.split("/").pop();
    return {
      id: metadata?.id || filename,
      key,
      filename,
      url: `${PHOTO_BASE_URL}/${encodedKey}`,
      caption: metadata?.caption || filename.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "),
      date: metadata?.date || "",
      createdAt: metadata?.createdAt || object.uploaded.toISOString(),
      updatedAt: metadata?.updatedAt || object.uploaded.toISOString(),
      layout: `layout-${index % 20 + 1}`
    };
  });
}
__name(getMetadata, "getMetadata");
async function handleLogin(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const form = await request.formData();
  const anniversary = String(form.get("anniversary") || "").replace(/\D/g, "");
  if (anniversary !== ANNIVERSARY) {
    return json({ error: "That date is not quite right. Try again, love." }, 401);
  }
  const value = "anniversary-verified";
  const signature = await sign(value, env.SITE_ACCESS_SECRET);
  return json(
    { ok: true },
    200,
    { "set-cookie": sessionCookie(request, `${value}.${signature}`) }
  );
}
__name(handleLogin, "handleLogin");
async function isAuthorized(request, env) {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith("love_session="))?.slice("love_session=".length);
  return verifySignedCookie(cookie, env.SITE_ACCESS_SECRET);
}
__name(isAuthorized, "isAuthorized");
async function handlePhotos(request, env) {
  if (!await isAuthorized(request, env)) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }
  if (request.method === "GET") {
    return json(await getMetadata(env));
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }
  return handleUpload(request, env);
}
__name(handlePhotos, "handlePhotos");
async function handleUpload(request, env) {
  if (!await isAuthorized(request, env)) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }
  const form = await request.formData();
  const file = form.get("photo");
  if (!(file instanceof File)) {
    return json({ error: "Choose a picture to add." }, 400);
  }
  if (file.size > 15 * 1024 * 1024) {
    return json({ error: "That picture is larger than 15 MB." }, 413);
  }
  if (file.type !== "image/jpeg") {
    return json({ error: "Please upload a JPG image." }, 400);
  }
  const date = String(form.get("date") || "").trim().slice(0, 40);
  const caption = String(form.get("caption") || "").trim().slice(0, 180);
  if (!date) return json({ error: "Choose a date for this memory." }, 400);
  const id = crypto.randomUUID();
  const key = `images/${id}.jpeg`;
  await env.PHOTOS_BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: "image/jpeg", cacheControl: "public, max-age=31536000" }
  });
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const photo = {
    id,
    key,
    url: `${PHOTO_BASE_URL}/${key}`,
    caption,
    date,
    createdAt: now,
    updatedAt: now
  };
  try {
    await env.shc_photos_metadata.prepare(
      "INSERT INTO photos (id, key, url, caption, date, createdAt, updatedAt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
    ).bind(photo.id, photo.key, photo.url, photo.caption, photo.date, photo.createdAt, photo.updatedAt).run();
  } catch (error) {
    await env.PHOTOS_BUCKET.delete(key);
    throw error;
  }
  return json(photo, 201);
}
__name(handleUpload, "handleUpload");
async function handleLogout(request) {
  return json(
    { ok: true },
    200,
    { "set-cookie": "love_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" }
  );
}
__name(handleLogout, "handleLogout");
async function handlePhotoDelete(request, env, id) {
  if (!await isAuthorized(request, env)) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }
  const result = await env.shc_photos_metadata.prepare("SELECT id, key FROM photos WHERE id = ?1").bind(id).first();
  if (!result) return json({ ok: true, idempotent: true }, 200);
  await env.PHOTOS_BUCKET.delete(result.key);
  await env.shc_photos_metadata.prepare("DELETE FROM photos WHERE id = ?1").bind(id).run();
  return json({ ok: true }, 200);
}
__name(handlePhotoDelete, "handlePhotoDelete");
async function handlePhotoPatch(request, env, id) {
  if (!await isAuthorized(request, env)) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  const caption = body.caption === void 0 ? void 0 : String(body.caption).trim().slice(0, 180);
  const date = body.date === void 0 ? void 0 : String(body.date).trim().slice(0, 40);
  if (caption === void 0 && date === void 0) {
    return json({ error: "Provide caption or date." }, 400);
  }
  if (date !== void 0 && !date) {
    return json({ error: "Choose a date for this memory." }, 400);
  }
  const existing = await env.shc_photos_metadata.prepare("SELECT id, key, url, caption, date, createdAt, updatedAt FROM photos WHERE id = ?1").bind(id).first();
  if (!existing) return json({ error: "Photo not found." }, 404);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await env.shc_photos_metadata.prepare(
    "UPDATE photos SET caption = ?1, date = ?2, updatedAt = ?3 WHERE id = ?4"
  ).bind(
    caption === void 0 ? existing.caption : caption,
    date === void 0 ? existing.date : date,
    now,
    id
  ).run();
  return json({
    ...existing,
    caption: caption === void 0 ? existing.caption : caption,
    date: date === void 0 ? existing.date : date,
    updatedAt: now
  }, 200);
}
__name(handlePhotoPatch, "handlePhotoPatch");
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/login") return handleLogin(request, env);
    if (url.pathname === "/api/logout") return handleLogout(request);
    if (url.pathname === "/api/upload" && request.method === "POST") {
      return handleUpload(request, env);
    }
    if (url.pathname.startsWith("/api/photos/") && request.method === "DELETE") {
      const id = decodeURIComponent(url.pathname.slice("/api/photos/".length));
      return handlePhotoDelete(request, env, id);
    }
    if (url.pathname.startsWith("/api/photos/") && request.method === "PATCH") {
      const id = decodeURIComponent(url.pathname.slice("/api/photos/".length));
      return handlePhotoPatch(request, env, id);
    }
    if (url.pathname === "/api/photos") return handlePhotos(request, env);
    if (url.pathname === "/login" || url.pathname === "/login/" || url.pathname === "/login.html") {
      const loginResponse = await env.ASSETS.fetch(`${url.origin}/login.html`);
      return new Response(loginResponse.body, {
        status: loginResponse.status,
        headers: noStoreHeaders(Object.fromEntries(loginResponse.headers))
      });
    }
    if (url.pathname.startsWith("/static/")) {
      return env.ASSETS.fetch(request);
    }
    {
      const cookieHeader = request.headers.get("cookie") || "";
      const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith("love_session="))?.slice("love_session=".length);
      if (!await verifySignedCookie(cookie, env.SITE_ACCESS_SECRET)) {
        return new Response(null, {
          status: 302,
          headers: noStoreHeaders({ location: `${url.origin}/login` })
        });
      }
    }
    if (url.pathname === "/gallery" || url.pathname === "/gallery/" || url.pathname === "/gallery.html") {
      const assetResponse2 = await env.ASSETS.fetch(`${url.origin}/gallery.html`);
      return new Response(assetResponse2.body, {
        status: assetResponse2.status,
        headers: noStoreHeaders(Object.fromEntries(assetResponse2.headers))
      });
    }
    if (url.pathname === "/add" || url.pathname === "/add/" || url.pathname === "/add.html") {
      const assetResponse2 = await env.ASSETS.fetch(`${url.origin}/add.html`);
      return new Response(assetResponse2.body, {
        status: assetResponse2.status,
        headers: noStoreHeaders(Object.fromEntries(assetResponse2.headers))
      });
    }
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = noStoreHeaders(Object.fromEntries(assetResponse.headers));
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      headers
    });
  }
};

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-ca1I8f/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-ca1I8f/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
