# A Love Letter

A Dockerized Flask scrapbook styled as a cream, green, purple, and pink love letter.

## Pages

- `/` - scrolling collage and love-letter introduction
- `/gallery` - all uploaded pictures
- `/add` - upload a picture with an optional caption and date
- `/login` - anniversary date gate

The backend is split by responsibility:

- `routes/pages.py` - HTML page routes
- `routes/photos.py` - upload storage and photo API
- `templates/` - separate templates for each page
- `static/css/` - shared and page-specific styles
- `static/js/` - page-specific behavior

## Run with Docker

```bash
docker compose up --build
```

Open <http://127.0.0.1:5050>.

Uploaded pictures and `photos.json` persist in `static/uploads`, mounted into the container by Docker Compose.

## Run without Docker

```bash
python -m pip install -r requirements.txt
python app.py
```

## Customize

- Edit the collage text and placeholders in `templates/index.html`.
- Edit the sample palette variables in `static/css/base.css`.
- Change the scrolling reveal behavior in `static/js/collage.js`.
- Replace the “PHOTO” placeholders with real images later; the uploader supports JPG, PNG, and WEBP files up to 15 MB and converts them to JPEG.

## Portable deployment

The photo API has a provider-independent contract:

- `GET /api/photos`
- `POST /api/photos`

Storage is selected through `STORAGE_BACKEND`. The local adapter is enabled by default and persists uploads in `static/uploads/`.

To build a static demo preview:

```bash
python build_static.py
```

The output is written to `build-static/`. It includes demo gallery data and disables uploads because static hosting has no API. Deploy that folder to GitHub Pages or Cloudflare Pages.

When a provider-specific storage adapter is added, keep the same JSON response shape and switch adapters in `app.py` rather than changing the frontend. Cloudflare R2 implementation is intentionally not enabled in `storage/r2.py` until R2 credentials or bindings are configured.
# Cloudflare gallery storage

The live `shc03` Worker uses:

- D1 binding `shc_photos_metadata` to the `shc-photos-metadata` database for photo metadata.
- R2 binding `PHOTOS_BUCKET` to the `shc-photos` bucket for image objects under `images/<id>.jpeg`.
- Secret `SITE_ACCESS_SECRET` for signed session cookies. If unset, the Worker uses its local anniversary-derived fallback secret.

Apply the D1 migration with:

```bash
npx wrangler d1 execute shc-photos-metadata --remote --file=migrations/0001_create_photos.sql
python3 build_static.py
npx wrangler deploy
```

The static `photos.json` file is demo/fallback data only. Live gallery records come from D1 and are never overwritten by `build-static` assets. Existing R2 `photos.json` records are imported into D1 on the first authenticated metadata read.
