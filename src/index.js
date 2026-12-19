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
  const metadataObject = await env.PHOTOS_BUCKET.get(METADATA_KEY);
  if (metadataObject) {
    try {
      return JSON.parse(await metadataObject.text());
    } catch {
      return [];
    }
  }
  try {
    const response = await env.ASSETS.fetch(`${origin}/static/data/photos.json`);
    return response.ok ? await response.json() : [];
  } catch {
    return [];
  }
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

async function handlePhotos(request, env) {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("love_session="))
    ?.slice("love_session=".length);
  if (!(await verifySignedCookie(cookie, env.SITE_ACCESS_SECRET))) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }

  const origin = new URL(request.url).origin;

  if (request.method === "GET") {
    return json(await getMetadata(env, origin));
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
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
  const key = `images/${id}.jpg`;
  await env.PHOTOS_BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: "image/jpeg", cacheControl: "public, max-age=31536000" },
  });

  const metadata = await getMetadata(env, origin);
  const photo = {
    id,
    url: `${PHOTO_BASE_URL}/${key}`,
    caption,
    date,
  };
  await env.PHOTOS_BUCKET.put(
    METADATA_KEY,
    JSON.stringify([photo, ...metadata], null, 2),
  );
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
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("love_session="))
    ?.slice("love_session=".length);
  if (!(await verifySignedCookie(cookie, env.SITE_ACCESS_SECRET))) {
    return json({ error: "Please enter our anniversary date first." }, 401);
  }

  const origin = new URL(request.url).origin;
  const metadata = await getMetadata(env, origin);
  const photo = metadata.find((item) => item.id === id);
  if (!photo) return json({ error: "Photo not found." }, 404);

  if (photo.url) {
    const imageUrl = new URL(photo.url);
    const objectKey = imageUrl.pathname.replace(/^\/+/, "");
    await env.PHOTOS_BUCKET.delete(objectKey);
  }

  await env.PHOTOS_BUCKET.put(
    METADATA_KEY,
    JSON.stringify(metadata.filter((item) => item.id !== id), null, 2),
  );
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/login") return handleLogin(request, env);
    if (url.pathname === "/api/logout") return handleLogout(request);
    if (url.pathname.startsWith("/api/photos/") && request.method === "DELETE") {
      const id = decodeURIComponent(url.pathname.slice("/api/photos/".length));
      return handlePhotoDelete(request, env, id);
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
