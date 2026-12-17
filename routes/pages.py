"""HTML pages for the collage, gallery, and add-photo flows."""

from flask import Blueprint, render_template

pages = Blueprint("pages", __name__)


@pages.get("/")
def home():
    return render_template("index.html")


@pages.get("/gallery")
def gallery():
    return render_template("gallery.html")


@pages.get("/add")
def add_photo():
    return render_template("add.html")
