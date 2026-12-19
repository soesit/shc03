"""Photo storage and JSON API."""

import secrets

from flask import Blueprint, current_app, jsonify, request
from werkzeug.utils import secure_filename
from werkzeug.datastructures import FileStorage

photos_api = Blueprint("photos_api", __name__)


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
    return jsonify(current_app.extensions["photo_storage"].list_photos())


@photos_api.post("/api/photos")
def upload_photo():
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
