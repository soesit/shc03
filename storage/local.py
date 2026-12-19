"""Persistent local-filesystem photo storage adapter."""

import json
import uuid
from pathlib import Path


class LocalPhotoStorage:
    ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}

    def __init__(self, base_dir, public_url_prefix="/static/uploads"):
        self.upload_dir = Path(base_dir) / "static" / "uploads"
        self.data_file = self.upload_dir / "photos.json"
        self.static_manifest = Path(base_dir) / "static" / "data" / "photos.json"
        self.public_url_prefix = public_url_prefix.rstrip("/")
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    def list_photos(self):
        static_photos = self._load_static_photos()
        uploaded_photos = self._load_uploaded_photos()
        return uploaded_photos + static_photos

    def _load_static_photos(self):
        if not self.static_manifest.exists():
            return []
        try:
            with self.static_manifest.open(encoding="utf-8") as photo_file:
                data = json.load(photo_file)
        except (OSError, json.JSONDecodeError):
            return []
        return data if isinstance(data, list) else []

    def _load_uploaded_photos(self):
        if not self.data_file.exists():
            return []
        try:
            with self.data_file.open(encoding="utf-8") as photo_file:
                data = json.load(photo_file)
        except (OSError, json.JSONDecodeError):
            return []
        if not isinstance(data, list):
            return []
        return [self._with_public_url(photo) for photo in data]

    def save_photo(self, photo, file_bytes):
        original_name = photo["filename"]
        extension = Path(original_name).suffix.lower()
        if extension not in self.ALLOWED_EXTENSIONS:
            raise ValueError("Use a JPG, PNG, GIF, or WEBP image.")

        record = {
            "id": uuid.uuid4().hex,
            "filename": uuid.uuid4().hex + extension,
            "caption": photo.get("caption", "")[:180],
            "date": photo.get("date", "")[:40],
        }
        destination = self.upload_dir / record["filename"]
        destination.write_bytes(file_bytes)

        photos = self._load_uploaded_photos()
        photos.insert(0, record)
        try:
            with self.data_file.open("w", encoding="utf-8") as photo_file:
                json.dump(photos, photo_file, ensure_ascii=False, indent=2)
        except OSError:
            if destination.exists():
                destination.unlink()
            raise
        return self._with_public_url(record)

    def update_photo(self, photo_id, updates):
        photos = self._load_uploaded_photos()
        record = next((photo for photo in photos if photo["id"] == photo_id), None)
        if record is None:
            return None
        if "caption" in updates:
            record["caption"] = updates["caption"]
        if "date" in updates:
            record["date"] = updates["date"]
        with self.data_file.open("w", encoding="utf-8") as photo_file:
            json.dump(photos, photo_file, ensure_ascii=False, indent=2)
        return self._with_public_url(record)

    def delete_photo(self, photo_id):
        photos = self._load_uploaded_photos()
        record = next((photo for photo in photos if photo["id"] == photo_id), None)
        if record is None:
            return True
        destination = self.upload_dir / record["filename"]
        if destination.exists():
            destination.unlink()
        with self.data_file.open("w", encoding="utf-8") as photo_file:
            json.dump(
                [photo for photo in photos if photo["id"] != photo_id],
                photo_file,
                ensure_ascii=False,
                indent=2,
            )
        return True

    def _with_public_url(self, photo):
        public_photo = dict(photo)
        public_photo["url"] = "{}/{}".format(
            self.public_url_prefix,
            photo["filename"],
        )
        return public_photo
