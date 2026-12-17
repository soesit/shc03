"""Application entry point for the couple's scrapbook."""

import os
from pathlib import Path

from flask import Flask

from routes.pages import pages
from routes.photos import photos_api
from storage.local import LocalPhotoStorage


def create_app():
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024
    app.config["API_BASE"] = os.environ.get("API_BASE", "/api")
    app.config["PHOTO_BASE_URL"] = os.environ.get(
        "PHOTO_BASE_URL",
        "https://photos.sydneychrome.com",
    ).rstrip("/")
    app.config["STORAGE_BACKEND"] = os.environ.get("STORAGE_BACKEND", "local")

    if app.config["STORAGE_BACKEND"] != "local":
        raise RuntimeError(
            "Unsupported STORAGE_BACKEND '{}'. Available adapter: local.".format(
                app.config["STORAGE_BACKEND"]
            )
        )
    app.extensions["photo_storage"] = LocalPhotoStorage(
        Path(__file__).resolve().parent
    )

    @app.context_processor
    def app_config():
        return {
            "app_config": {
                "apiBase": app.config["API_BASE"],
                "photoBaseUrl": app.config["PHOTO_BASE_URL"],
                "uploadsEnabled": True,
            }
        }

    app.register_blueprint(pages)
    app.register_blueprint(photos_api)

    @app.errorhandler(413)
    def upload_too_large(_error):
        return {"error": "That photo is larger than 12 MB."}, 413

    return app


app = create_app()

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("SCRAPBOOK_DEBUG") == "1",
    )
