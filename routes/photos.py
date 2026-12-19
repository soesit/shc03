"""Photo storage and JSON API."""

import secrets

from flask import Blueprint, current_app, jsonify, request, session
from werkzeug.utils import secure_filename
from werkzeug.datastructures import FileStorage

photos_api = Blueprint("photos_api", __name__)


def require_photo_auth():
    if not session.get("anniversary_verified"):
        return jsonify(error="Please enter our anniversary date first."), 401
    return None


@photos_api.post("/api/login")
def login():
    from flask import session

    anniversary = request.form.get("anniversary", "").strip()
    if not secrets.compare_digest(anniversary, "09282026"):
        return jsonify(error="That date is not quite right. Try again, love."), 401
    session.clear()
    session["anniversary_verified"] = True
    return jsonify(ok=True)


@photos_api.post("/api/logout")
def logout():
    from flask import session

    session.clear()
    return jsonify(ok=True)


@photos_api.get("/api/photos")
def get_photos():
    auth_error = require_photo_auth()
    if auth_error:
        return auth_error
    return jsonify(current_app.extensions["photo_storage"].list_photos())


@photos_api.post("/api/photos")
def upload_photo():
    auth_error = require_photo_auth()
    if auth_error:
        return auth_error
    uploaded_file: FileStorage = request.files.get("photo")
    if uploaded_file is None or not uploaded_file.filename:
        return jsonify(error="Choose a photo to add."), 400

    original_name = secure_filename(uploaded_file.filename)
    if "." not in original_name:
        return jsonify(error="Use a JPG, PNG, GIF, or WEBP image."), 400

    try:
        photo = current_app.extensions["photo_storage"].save_photo(
            {
                "filename": original_name,
                "caption": request.form.get("caption", "").strip(),
                "date": request.form.get("date", "").strip(),
            },
            uploaded_file.read(),
        )
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except (OSError, RuntimeError) as error:
        return jsonify(error="The photo could not be saved."), 500
    return jsonify(photo), 201


@photos_api.post("/api/upload")
def upload_photo_alias():
    return upload_photo()


@photos_api.patch("/api/photos/<photo_id>")
def update_photo(photo_id):
    auth_error = require_photo_auth()
    if auth_error:
        return auth_error
    body = request.get_json(silent=True) or {}
    updates = {}
    if "caption" in body:
        updates["caption"] = str(body["caption"]).strip()[:180]
    if "date" in body:
        updates["date"] = str(body["date"]).strip()[:40]
    if not updates:
        return jsonify(error="Provide caption or date."), 400
    if "date" in updates and not updates["date"]:
        return jsonify(error="Choose a date for this memory."), 400
    photo = current_app.extensions["photo_storage"].update_photo(photo_id, updates)
    if photo is None:
        return jsonify(error="Photo not found."), 404
    return jsonify(photo), 200


@photos_api.delete("/api/photos/<photo_id>")
def delete_photo(photo_id):
    auth_error = require_photo_auth()
    if auth_error:
        return auth_error
    current_app.extensions["photo_storage"].delete_photo(photo_id)
    return jsonify(ok=True), 200
