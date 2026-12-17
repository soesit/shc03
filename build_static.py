"""Build a static, API-free preview of the HTML and assets.

Run: python build_static.py
Output: build-static/

The static preview uses demo gallery data. Upload controls are hidden.
"""

from pathlib import Path
import shutil

from app import create_app

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "build-static"


def main():
    if OUTPUT.exists():
        shutil.rmtree(str(OUTPUT))
    shutil.copytree(
        str(ROOT / "static"),
        str(OUTPUT / "static"),
        ignore=shutil.ignore_patterns("images", ".DS_Store"),
    )

    app = create_app()
    app.config["TESTING"] = True
    app.config["API_BASE"] = "./static/data"
    app.config["STATIC_BUILD"] = True

    client = app.test_client()
    pages = {
        "/": "index.html",
        "/gallery": "gallery.html",
        "/add": "add.html",
    }

    for route, filename in pages.items():
        response = client.get(route)
        if response.status_code != 200:
            raise RuntimeError("Could not render {}: {}".format(route, response.status_code))
        html = response.get_data(as_text=True)
        html = html.replace('href="/"', 'href="./index.html"')
        html = html.replace('href="/gallery"', 'href="./gallery.html"')
        html = html.replace('href="/add"', 'href="./add.html"')
        html = html.replace('href="/static/', 'href="./static/')
        html = html.replace('src="/static/', 'src="./static/')
        html = html.replace('"apiBase": "/api"', '"apiBase": "./static/data"')
        if filename == "add.html":
            html = html.replace('"uploadsEnabled": true', '"uploadsEnabled": false')
        (OUTPUT / filename).write_text(html, encoding="utf-8")

    print("Static preview built in {}".format(OUTPUT))


if __name__ == "__main__":
    main()
