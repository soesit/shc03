const ANNIVERSARY = "09282026";
const PHOTO_BASE_URL = "https://photos.sydneychrome.com";
const METADATA_KEY = "photos.json";
const WORKER_VERSION = "gate-e47149f";

function json(value, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-worker-version": WORKER_VERSION,
      ...extraHeaders,
    },
  });
}

async function hmacSecret(secret) {
  const signingSecret = secret || `anniversary-signing-${ANNIVERSARY}`;
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(signingSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function sign(value, secret) {
  const key = await hmacSecret(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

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

function sessionCookie(request, value) {
  const secure = new URL(request.url).protocol === "https:";
  return `love_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure ? "; Secure" : ""}`;
}

function noStoreHeaders(extraHeaders = {}) {
  return {
    ...extraHeaders,
    "x-worker-version": WORKER_VERSION,
    "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
    "pragma": "no-cache",
  };
}

async function getMetadata(env, origin) {
  const count = await env.shc_photos_metadata
    .prepare("SELECT COUNT(*) AS count FROM photos")
    .first("count");
  if (Number(count) > 0) {
    const result = await env.shc_photos_metadata
      .prepare(
        "SELECT id, key, url, caption, date, createdAt, updatedAt FROM photos ORDER BY createdAt DESC",
      )
      .all();
    return result.results || [];
  }

  const metadataObject = await env.PHOTOS_BUCKET.get(METADATA_KEY);
  if (!metadataObject) return [];
  try {
    const legacy = JSON.parse(await metadataObject.text());
    if (!Array.isArray(legacy)) return [];
    const now = new Date().toISOString();
    const statements = legacy
      .filter((photo) => photo && photo.id && photo.url)
      .map((photo) => {
        const key = new URL(photo.url).pathname.replace(/^\/+/, "");
        return env.shc_photos_metadata.prepare(
          "INSERT OR IGNORE INTO photos (id, key, url, caption, date, createdAt, updatedAt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        ).bind(
          String(photo.id),
          key,
          String(photo.url),
          String(photo.caption || ""),
          String(photo.date || ""),
          now,
          now,
        );
      });
    if (statements.length) await env.shc_photos_metadata.batch(statements);
  } catch {
    return [];
  }
  const migrated = await env.shc_photos_metadata
    .prepare(
      "SELECT id, key, url, caption, date, createdAt, updatedAt FROM photos ORDER BY createdAt DESC",
    )
    .all();
  return migrated.results || [];
}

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
    { "set-cookie": sessionCookie(request, `${value}.${signature}`) },
  );
}

async function isAuthorized(request, env) {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("love_session="))
    ?.slice("love_session=".length);
  return verifySignedCookie(cookie, env.SITE_ACCESS_SECRET);
}

async function handlePhotos(request, env) {
  if (!(await isAuthorized(request, env))) {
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

async function handleUpload(request, env) {
  if (!(await isAuthorized(request, env))) {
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
    httpMetadata: { contentType: "image/jpeg", cacheControl: "public, max-age=31536000" },
  });
  const now = new Date().toISOString();
  const photo = {
    id,
    key,
    url: `${PHOTO_BASE_URL}/${key}`,
    caption,
    date,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await env.shc_photos_metadata.prepare(
      "INSERT INTO photos (id, key, url, caption, date, createdAt, updatedAt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
    ).bind(photo.id, photo.key, photo.url, photo.caption, photo.date, photo.createdAt, photo.updatedAt).run();
  } catch (error) {
    await env.PHOTOS_BUCKET.delete(key);
    throw error;
  }
  return json(photo, 201);
}

async function handleLogout(request) {
  return json(
    { ok: true },
    200,
    { "set-cookie": "love_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" },
  );
}

async function handlePhotoDelete(request, env, id) {
  if (!(await isAuthorized(request, env))) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }

  const result = await env.shc_photos_metadata
    .prepare("SELECT id, key FROM photos WHERE id = ?1")
    .bind(id)
    .first();
  if (!result) return json({ ok: true, idempotent: true }, 200);

  await env.PHOTOS_BUCKET.delete(result.key);
  await env.shc_photos_metadata
    .prepare("DELETE FROM photos WHERE id = ?1")
    .bind(id)
    .run();
  return json({ ok: true }, 200);
}

async function handlePhotoPatch(request, env, id) {
  if (!(await isAuthorized(request, env))) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  const caption = body.caption === undefined
    ? undefined
    : String(body.caption).trim().slice(0, 180);
  const date = body.date === undefined
    ? undefined
    : String(body.date).trim().slice(0, 40);
  if (caption === undefined && date === undefined) {
    return json({ error: "Provide caption or date." }, 400);
  }
  if (date !== undefined && !date) {
    return json({ error: "Choose a date for this memory." }, 400);
  }

  const existing = await env.shc_photos_metadata
    .prepare("SELECT id, key, url, caption, date, createdAt, updatedAt FROM photos WHERE id = ?1")
    .bind(id)
    .first();
  if (!existing) return json({ error: "Photo not found." }, 404);

  const now = new Date().toISOString();
  await env.shc_photos_metadata.prepare(
    "UPDATE photos SET caption = ?1, date = ?2, updatedAt = ?3 WHERE id = ?4",
  ).bind(
    caption === undefined ? existing.caption : caption,
    date === undefined ? existing.date : date,
    now,
    id,
  ).run();

  return json({
    ...existing,
    caption: caption === undefined ? existing.caption : caption,
    date: date === undefined ? existing.date : date,
    updatedAt: now,
  }, 200);
}

export default {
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

    if (
      url.pathname === "/login" ||
      url.pathname === "/login/" ||
      url.pathname === "/login.html"
    ) {
      const loginResponse = await env.ASSETS.fetch(`${url.origin}/login.html`);
      return new Response(loginResponse.body, {
        status: loginResponse.status,
        headers: noStoreHeaders(Object.fromEntries(loginResponse.headers)),
      });
    }

    if (url.pathname.startsWith("/static/")) {
      return env.ASSETS.fetch(request);
    }

    {
      const cookieHeader = request.headers.get("cookie") || "";
      const cookie = cookieHeader
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith("love_session="))
        ?.slice("love_session=".length);
      if (!(await verifySignedCookie(cookie, env.SITE_ACCESS_SECRET))) {
        return new Response(null, {
          status: 302,
          headers: noStoreHeaders({ location: `${url.origin}/login` }),
        });
      }
    }

    if (
      url.pathname === "/gallery" ||
      url.pathname === "/gallery/" ||
      url.pathname === "/gallery.html"
    ) {
      const assetResponse = await env.ASSETS.fetch(`${url.origin}/gallery.html`);
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        headers: noStoreHeaders(Object.fromEntries(assetResponse.headers)),
      });
    }

    if (url.pathname === "/add" || url.pathname === "/add/" || url.pathname === "/add.html") {
      const assetResponse = await env.ASSETS.fetch(`${url.origin}/add.html`);
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        headers: noStoreHeaders(Object.fromEntries(assetResponse.headers)),
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = noStoreHeaders(Object.fromEntries(assetResponse.headers));
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      headers,
    });
  },
};
