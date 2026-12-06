"""Green Guide's standalone public-data pilot."""
from importlib import import_module
import json
import os
import pkgutil
from pathlib import Path

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException
from ._weekly_api import weekly

from . import __path__ as package_paths
from .catalog import dataset, location, normalize, offers, product_view, products

STATIC = Path(__file__).resolve().parents[1] / "static"


def feature_modules():
    modules = {}
    for module in pkgutil.iter_modules(package_paths):
        if module.name in {"app", "catalog"} or module.name.startswith("_"):
            continue
        feature = import_module(f".{module.name}", __package__)
        if hasattr(feature, "FEATURE"):
            modules[feature.FEATURE["id"]] = feature
    return modules


def create_app():
    app = Flask(__name__, static_folder=str(STATIC), static_url_path="/assets")
    app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024
    app.config["WEEKLY_DB"] = os.environ.get("GREEN_GUIDE_WEEKLY_DB", str(STATIC.parent / "instance" / "weekly.sqlite"))
    app.config["WEEKLY_SECURE_COOKIE"] = os.environ.get("GREEN_GUIDE_SECURE_COOKIE", "0") == "1"
    app.register_blueprint(weekly)
    features = feature_modules()

    @app.get("/")
    def index():
        return app.send_static_file("index.html")

    @app.get("/weekly")
    def weekly_page():
        return app.send_static_file("weekly.html")

    @app.errorhandler(HTTPException)
    def http_error(error):
        return {"error": error.description}, error.code

    @app.get("/health")
    def health():
        return {"status": "ok", "catalog_loaded": bool(products())}

    @app.get("/api/features")
    def list_features():
        store = location()
        local = [product_view(code, store) for code, loc in offers() if loc == store]
        featured = next((p for p in local if p["family"] == "oat" and p["millilitres"]), local[0])
        descriptors = []
        for name, feature in features.items():
            descriptor = dict(feature.FEATURE)
            if hasattr(feature, "example"):
                descriptor["example"] = feature.example(featured)
            elif name == "substitutes":
                descriptor["example"] = {"code": featured["code"], "location": store}
            descriptors.append(descriptor)
        return {"features": descriptors, "dataset": dataset()["manifest"]}

    @app.get("/api/catalog")
    def catalog():
        store = location(request.args.get("location"))
        query = normalize(request.args.get("q", "")[:150])
        candidates = [
            product_view(code, store) for code, item in products().items()
            if not query or query in normalize(f'{item["name"]} {item["brand"]} {code}')
        ]
        return {"products": sorted(candidates, key=lambda item: (not item["offer"], item["name"]))[:60]}

    @app.post("/api/<feature_id>")
    def execute(feature_id):
        feature = features.get(feature_id)
        if not feature:
            return {"error": "Unknown feature."}, 404
        if request.mimetype == "multipart/form-data":
            if not hasattr(feature, "run_upload") or "image" not in request.files:
                return {"error": "This feature requires a supported image upload."}, 400
            data = request.files["image"].read()
            if feature.FEATURE.get("upload_with_payload"):
                payload = json.loads(request.form.get("payload", "{}"))
                if not isinstance(payload, dict):
                    raise ValueError("Supply a JSON object for the receipt options.")
                return jsonify(feature.run_upload(data, payload))
            return jsonify(feature.run_upload(data))
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return {"error": "Supply a JSON object."}, 400
        return jsonify(feature.run(payload))

    @app.errorhandler(ValueError)
    def invalid(error):
        return {"error": str(error)}, 400

    @app.errorhandler(413)
    def oversized(_error):
        return {"error": "The upload exceeds 8 MiB."}, 413

    return app
