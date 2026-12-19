"""HTML pages for the collage, gallery, and add-photo flows."""

from flask import Blueprint, current_app, redirect, render_template, request, session

pages = Blueprint("pages", __name__)


@pages.before_app_request
def require_anniversary():
    public_paths = (
        "/login",
        "/api/login",
        "/api/logout",
        "/api/upload",
        "/api/photos",
        "/static/",
    )
    if any(request.path.startswith(path) for path in public_paths):
        return None
    if not session.get("anniversary_verified"):
        return redirect("/login")


@pages.get("/")
def home():
    return render_template("index.html")


@pages.get("/gallery")
def gallery():
    return render_template("gallery.html")


@pages.get("/add")
def add_photo():
    return render_template("add.html")


@pages.get("/login")
def login():
    if current_app.config.get("STATIC_BUILD"):
        return render_template("login.html")
    if session.get("anniversary_verified"):
        return redirect("/")
    return render_template("login.html")
