"""Versioned job worker for Green Guide's MongoDB platform."""

from datetime import datetime, timedelta, timezone
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
import sys
import time
import uuid
from urllib.parse import urlparse
from io import BytesIO

from pymongo import MongoClient, ReturnDocument
from opentelemetry import propagate, trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import (
    BatchSpanProcessor,
    ConsoleSpanExporter,
    SimpleSpanProcessor,
)
from pypdf import PdfReader
from recommender import recommend
from PIL import Image
import zxingcpp

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pilot"))
from green_guide._ocr import open_image
from green_guide import evidence, photo, substitutes
from green_guide.optimizer import Choice, solve
from tools.bench_genie import benchmark as genie_benchmark

SCHEMA = "pack-features-v1"
POLICY = "equivalent-volume-v1"
MAJOR = "catalog-run-v1"
STORE = Path(os.getenv("OBJECT_DIR", str(ROOT / "platform/.private/objects")))
BUCKET = os.getenv("OBJECT_BUCKET")
USE_MONGO = os.getenv("OBJECT_STORE") == "mongo"
OBJECTS = None
LIMIT = 3


def now():
    return datetime.now(timezone.utc)


def sha(content):
    return hashlib.sha256(content).hexdigest()


def dump(value):
    return (
        json.dumps(value, sort_keys=True, ensure_ascii=False, default=str) + "\n"
    ).encode()


def s3():
    import boto3
    from botocore.config import Config

    return boto3.client(
        "s3",
        endpoint_url=os.getenv("OBJECT_ENDPOINT") or None,
        region_name=os.getenv("AWS_REGION", "us-east-1"),
        config=Config(s3={"addressing_style": "path"}),
    )


def object_path(key):
    if not re.fullmatch(r"[a-z][a-z0-9-]*/[0-9a-f]{64}", key):
        raise ValueError("Invalid object key")
    return STORE / key


def save(kind, content):
    digest = sha(content)
    key = f"{kind}/{digest}"
    target = object_path(key)
    if USE_MONGO:
        if len(content) > 8 * 1024 * 1024:
            raise ValueError("Object exceeds 8 MiB")
        OBJECTS.update_one(
            {"_id": key},
            {"$setOnInsert": {"content": content, "createdAt": now()}},
            upsert=True,
        )
    elif BUCKET:
        from botocore.exceptions import ClientError

        try:
            s3().put_object(Bucket=BUCKET, Key=key, Body=content, IfNoneMatch="*")
        except ClientError as error:
            if error.response["ResponseMetadata"]["HTTPStatusCode"] != 412:
                raise
    else:
        target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        temp = target.with_suffix("." + uuid.uuid4().hex)
        try:
            with open(temp, "xb") as handle:
                os.fchmod(handle.fileno(), 0o600)
                handle.write(content)
            try:
                os.link(temp, target)
            except FileExistsError:
                pass
        finally:
            temp.unlink(missing_ok=True)
    return {"key": key, "sha256": digest, "bytes": len(content)}


def read(ref):
    filename = object_path(ref["key"])
    if USE_MONGO:
        record = OBJECTS.find_one({"_id": ref["key"]})
        if not record:
            raise ValueError("Private object not found")
        value = record["content"]
    elif BUCKET:
        value = s3().get_object(Bucket=BUCKET, Key=ref["key"])["Body"].read()
    else:
        value = filename.read_bytes()
    if sha(value) != ref["sha256"]:
        raise ValueError("Private object checksum mismatch")
    return value


def optimize(payload):
    groups = [
        [
            Choice(row["code"], row["packs"], row["cents"], row["change"])
            for row in group
        ]
        for group in payload["groups"]
    ]
    status, chosen = solve(
        groups,
        payload["budget"],
        payload["maxChanges"],
        "fewest_changes" if payload["goal"] == "fewest" else "lowest_cost",
    )
    if status not in ("optimal", "feasible") and all(groups):
        keep = [
            next((row for row in group if not row.change), None) for group in groups
        ]
        if (
            status == "deadline"
            and all(keep)
            and sum(row.cents for row in keep) <= payload["budget"]
        ):
            status, chosen = "validated_fallback", keep
    lines = []
    for group, item in zip(payload["groups"], chosen):
        lines.append(
            next(
                row
                for row in group
                if row["code"] == item.code and row["packs"] == item.packs
            )
        )
    return {
        "status": status,
        "lines": lines if chosen else None,
        "total": sum(row["cents"] for row in lines),
        "budget": payload["budget"],
        "solver": "OR-Tools CP-SAT",
        "revision": payload["revision"],
    }


def barcode_fixture(code):
    barcode = zxingcpp.create_barcode(code, zxingcpp.BarcodeFormat.EAN13)
    image = zxingcpp.write_barcode_to_image(barcode, 330)
    return photo.classify(
        Image.frombytes("L", (image.shape[1], image.shape[0]), bytes(image))
    )


def extract(job):
    payload = job["payload"]
    data = read(payload["reference"])
    if job["type"] == "photo":
        result = photo.run_upload(data)
        result["acceptance"] = (
            "Exact decoded barcode only; photo candidates require confirmation."
        )
    elif payload["media"] == "application/pdf":
        pdf = PdfReader(BytesIO(data))
        if len(pdf.pages) > 12:
            raise ValueError("PDFs are limited to 12 pages")
        claims = []
        for number, page in enumerate(pdf.pages, 1):
            content = (page.extract_text() or "")[:12000]
            for claim in (
                evidence.run({"text": content})["claims"] if content.strip() else []
            ):
                claim["source"]["page"] = number
                claims.append(claim)
        result = {
            "claims": claims,
            "pages": len(pdf.pages),
            "summary": "Text-layer fields are retained for review. Use a page image for scanned-only PDFs.",
        }
    else:
        result = evidence.run_upload(data)
    # Raw files and full extracted source text stay private and are not emitted to telemetry.
    result["artifact"] = save("extractions", dump(result))
    return result


def evaluate(db, payload):
    catalog = db.settings.find_one({"_id": "catalog"})
    if not catalog or payload.get("catalogVersion") != catalog["catalogVersion"]:
        raise ValueError("Catalog version is not current")
    dataset = db.datasets.find_one({"_id": catalog["catalogVersion"]})
    rows = list(db.variants.find({"listed": True}).sort("_id", 1))
    pairs = {}
    for original in rows:
        candidates = [
            row
            for row in rows
            if row["_id"] != original["_id"]
            and row["family"] == original["family"] != "plant"
        ]
        candidates.sort(
            key=lambda row: (-substitutes.relevance(original, row), row["_id"])
        )
        pairs[original["_id"]] = [row["_id"] for row in candidates[:24]]
    pilot = ROOT / "pilot"
    evaluation_bytes = (pilot / "data/substitute_cases.json").read_bytes()
    fixture = json.loads(evaluation_bytes)["cases"]
    positives = [case for case in fixture if case["allowed"]]
    by_id = {row["_id"]: row for row in rows}
    prototype = {row["_id"]: row for row in rows}
    ranked_hits, baseline_hits, unsafe = 0, 0, 0

    def hits(case, candidates):
        # A common served sorting rule is applied to both selectors after current-offer filtering.
        plans = [
            row
            for row in substitutes.run(case)["substitutes"]
            if row["code"] in candidates
        ]
        return bool(set(case["allowed"]).intersection(row["code"] for row in plans[:3]))

    for case in positives:
        code = case["code"]
        ranked_hits += hits(case, pairs[code])
        baseline_hits += hits(
            case,
            {
                row["_id"]
                for row in rows
                if row["family"] == by_id[code]["family"] and row["_id"] != code
            },
        )
        unsafe += sum(
            prototype[item]["family"] != by_id[code]["family"] for item in pairs[code]
        )
    barcode_codes = list(photo.gallery())
    matched = sum(
        (barcode_fixture(code).get("product") or {}).get("code") == code
        for code in barcode_codes
    )
    unknown_rejected = barcode_fixture("5901234123457")["status"] == "unknown"
    ocr_report = json.loads((pilot / "reports/evidence.json").read_text())
    genie_report = genie_benchmark()
    ocr_spot_check = evidence.run({"text": "Boisson avoine 1 L\nPrix 2,29 EUR"})[
        "claims"
    ]
    source_checked = any(
        row["field"] == "observed_price"
        and row["value"] == 229
        and row["source"]["line"] == 2
        for row in ocr_spot_check
    )
    controls = {
        "photo": "barcode_only_auto_accept",
        "uncertain_photo": "review",
        "ocr_fields": "extracted_not_published",
        "genie": "deterministic_catalog_tools",
    }
    gates = [
        {
            "name": "Substitute top-three pooled against category baseline",
            "passed": bool(positives) and ranked_hits >= baseline_hits and unsafe == 0,
            "metric": {
                "cases": len(positives),
                "candidate_hits": ranked_hits,
                "baseline_hits": baseline_hits,
                "unsafe_pairs": unsafe,
            },
        },
        {
            "name": "Exact barcode / unknown barcode fixture",
            "passed": bool(barcode_codes)
            and matched == len(barcode_codes)
            and unknown_rejected,
            "metric": {
                "exact": matched,
                "cases": len(barcode_codes),
                "unknownRejected": unknown_rejected,
                "visualMode": "review",
            },
        },
        {
            "name": "OCR publication policy and EUR spot check",
            "passed": source_checked,
            "metric": {
                "referenceF1": ocr_report["f1"],
                "scope": "review only",
                "autoPublication": False,
                "sourceSpotCheck": source_checked,
            },
        },
        {
            "name": "Genie authored intent and allowed source regression",
            "passed": genie_report["tasks"] == genie_report["task_success"]
            and not genie_report["citation_url_source_host_errors"],
            "metric": {
                "tasks": genie_report["tasks"],
                "passed": genie_report["task_success"],
                "citationHostsChecked": genie_report[
                    "citation_urls_checked_for_allowed_source_host"
                ],
            },
        },
    ]
    gallery = save("models", dump(pairs))
    fixtures = {
        name: save("datasets", (pilot / "data" / name).read_bytes())
        for name in ("substitute_cases.json", "photo_gallery.json", "genie_cases.json")
    }
    ver = os.getenv("GREEN_GUIDE_GIT_REV") or "working-tree"
    manifest = {
        "catalogVersion": catalog["catalogVersion"],
        "featureSchema": SCHEMA,
        "comparisonPolicy": POLICY,
        "runner": MAJOR,
        "gitCommit": ver,
        "candidateArtifact": gallery,
        "dataset": dataset["objects"],
        "labels": fixtures,
        "referenceOcr": save(
            "evaluations", (pilot / "reports/evidence.json").read_bytes()
        ),
        "indexBuild": "mongo-lexical-v1",
        "trainingServingParity": "shared normalized catalog variants",
        "split": "authored policy fixture, no learning or shopper holdout",
        "controls": controls,
        "gates": gates,
    }
    release = sha(dump(manifest))
    for code, candidates in pairs.items():
        db.features.update_one(
            {"release": release, "code": code},
            {
                "$setOnInsert": {
                    "release": release,
                    "code": code,
                    "catalogVersion": catalog["catalogVersion"],
                    "featureSchema": SCHEMA,
                    "embeddingModel": "none-lexical-v1",
                    "candidates": candidates,
                }
            },
            upsert=True,
        )
    versioned = save("releases", dump(manifest))
    report = save("evaluations", dump({"release": release, "gates": gates}))
    status = "eligible" if all(g["passed"] for g in gates) else "blocked"
    db.runs.update_one(
        {"_id": release},
        {
            "$setOnInsert": {
                "createdAt": now(),
                "status": status,
                "catalogVersion": catalog["catalogVersion"],
                "featureSchema": SCHEMA,
                "comparisonPolicy": POLICY,
                "gitCommit": ver,
                "gates": gates,
                "artifacts": {
                    "manifest": versioned,
                    "evaluation": report,
                    "model": gallery,
                },
            }
        },
        upsert=True,
    )
    return {"release": release, "status": status, "gates": gates, "variants": len(rows)}


def publish_offers(db, payload):
    """Validate a whole observed-offer upload before exposing any record."""
    reference = payload["reference"]
    source = json.loads(read(reference))
    rows = source.get("offers", [])
    if not isinstance(rows, list) or not 1 <= len(rows) <= 300:
        raise ValueError("Unsupported number of offers")
    known = now()
    items = []
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid offer")
        try:
            valid = datetime.fromisoformat(row["validAt"].replace("Z", "+00:00"))
            link = urlparse(row["source"])
            price = row["cents"]
            place = row["location"]
            code = row["code"]
        except (TypeError, KeyError, AttributeError) as error:
            raise ValueError("Offer schema mismatch") from error
        if (
            type(price) is not int
            or not 0 < price <= 1000000
            or type(place) is not int
            or place < 1
            or valid.tzinfo is None
            or valid > known
            or link.scheme != "https"
            or not link.hostname
            or not isinstance(code, str)
            or not re.fullmatch(r"\d{8,14}", code)
            or row.get("currency") != "EUR"
            or row.get("stock", "unknown") not in ("in", "out", "unknown")
            or not db.variants.count_documents({"_id": code, "listed": True})
        ):
            raise ValueError("An offer has an invalid identity, unit, time or source")
        key = sha(dump({"version": reference["sha256"], "offer": row}))
        items.append(
            {
                **{
                    k: row[k]
                    for k in ("code", "cents", "currency", "location", "source")
                },
                "_id": key,
                "validAt": valid,
                "knownAt": known,
                "stock": row.get("stock", "unknown"),
                "datasetVersion": reference["sha256"],
            }
        )
    with db.client.start_session() as session:

        def publish(s):
            for item in items:
                db.offers.update_one(
                    {"_id": item["_id"]}, {"$setOnInsert": item}, upsert=True, session=s
                )
            db.datasets.update_one(
                {"_id": reference["sha256"]},
                {
                    "$setOnInsert": {
                        "schema": "observed-offers-v1",
                        "importedAt": known,
                        "observations": len(items),
                        "objects": {"offers": reference},
                    }
                },
                upsert=True,
                session=s,
            )

        session.with_transaction(publish)
    return {"datasetVersion": reference["sha256"], "offers": len(items)}


def promote(db, release, mode="active", percent=10):
    run = db.runs.find_one({"_id": release, "status": "eligible"})
    catalog = db.settings.find_one({"_id": "catalog"})
    if (
        not run
        or run["catalogVersion"] != catalog["catalogVersion"]
        or run["featureSchema"] != SCHEMA
        or run["comparisonPolicy"] != POLICY
    ):
        raise ValueError("Release is blocked or incompatible with the active catalog")
    for reference in run["artifacts"].values():
        read(reference)
    atomic = {
        "release": release,
        "featureSchema": SCHEMA,
        "comparisonPolicy": POLICY,
        "catalogVersion": catalog["catalogVersion"],
        "mode": mode,
        "percent": percent,
        "promotedAt": now(),
    }
    targets = {
        "active": "activeRelease",
        "shadow": "stagedRelease",
        "canary": "stagedRelease",
    }
    with db.client.start_session() as session:

        def switch(s):
            db.settings.update_one(
                {"_id": targets[mode]}, {"$set": atomic}, upsert=True, session=s
            )
            if mode == "active":
                db.settings.delete_one({"_id": "stagedRelease"}, session=s)
            db.promotions.insert_one(atomic.copy(), session=s)

        session.with_transaction(switch)
    return atomic


def claim(db):
    current = now()
    db.jobs.update_many(
        {
            "status": "running",
            "leaseUntil": {"$lt": current},
            "attempts": {"$gte": LIMIT},
        },
        {
            "$set": {
                "status": "dead",
                "error": "Worker lease exhausted",
                "finishedAt": current,
            }
        },
    )
    token = uuid.uuid4().hex
    return db.jobs.find_one_and_update(
        {
            "attempts": {"$lt": LIMIT},
            "$or": [
                {"status": {"$in": ["queued", "retry"]}, "nextAt": {"$lte": current}},
                {"status": "running", "leaseUntil": {"$lt": current}},
            ],
        },
        {
            "$set": {
                "status": "running",
                "leaseToken": token,
                "leaseUntil": current + timedelta(seconds=180),
                "startedAt": current,
            },
            "$inc": {"attempts": 1},
        },
        sort=[("nextAt", 1)],
        return_document=ReturnDocument.AFTER,
    )


def relay(db):
    for event in db.outbox.find({"sentAt": {"$exists": False}}).sort("at", 1).limit(30):
        db.events.update_one(
            {"_id": event["_id"]},
            {"$setOnInsert": {k: v for k, v in event.items() if k != "_id"}},
            upsert=True,
        )
        db.outbox.update_one({"_id": event["_id"]}, {"$set": {"sentAt": now()}})


def work(db, job):
    carrier = (
        {"traceparent": job["trace"]["traceparent"]}
        if job.get("trace", {}).get("traceparent")
        else {}
    )
    guard = {"_id": job["_id"], "status": "running", "leaseToken": job["leaseToken"]}
    tracer = trace.get_tracer("green-guide-worker")
    with tracer.start_as_current_span(
        f"job.{job['type']}", context=propagate.extract(carrier)
    ) as span:
        span.set_attribute("green_guide.job_type", job["type"])
        span.set_attribute("green_guide.job_attempt", job["attempts"])
        try:
            if job["type"] == "optimize":
                result = optimize(job["payload"])
            elif job["type"] == "recommend":
                result = recommend(db, job["owner"])
            elif job["type"] == "evaluate":
                result = evaluate(db, job["payload"])
            elif job["type"] == "import_offers":
                result = publish_offers(db, job["payload"])
            else:
                result = extract(job)
            db.jobs.update_one(
                guard,
                {
                    "$set": {
                        "status": "completed",
                        "result": result,
                        "finishedAt": now(),
                    },
                    "$unset": {"leaseToken": "", "leaseUntil": "", "error": ""},
                },
            )
        except Exception as error:
            terminal = isinstance(error, ValueError) or job["attempts"] >= LIMIT
            db.jobs.update_one(
                guard,
                {
                    "$set": {
                        "status": "dead" if terminal else "retry",
                        "error": "Invalid or unsupported input."
                        if isinstance(error, ValueError)
                        else "Worker could not complete processing.",
                        "nextAt": now() + timedelta(seconds=2 ** job["attempts"]),
                    },
                    "$unset": {"leaseToken": "", "leaseUntil": ""},
                },
            )
            print(
                dump(
                    {
                        "type": job["type"],
                        "error": type(error).__name__,
                        "attempt": job["attempts"],
                    }
                )
                .decode()
                .strip(),
                flush=True,
            )


def main():
    global OBJECTS
    p = argparse.ArgumentParser()
    p.add_argument("--evaluate", action="store_true")
    p.add_argument("--promote", metavar="RELEASE")
    p.add_argument("--stage", choices=("active", "shadow", "canary"), default="active")
    p.add_argument("--percent", type=int, default=10)
    p.add_argument("--once", action="store_true")
    args = p.parse_args()
    provider = TracerProvider()
    if os.getenv("OTEL_LOG_SPANS") == "1":
        provider.add_span_processor(SimpleSpanProcessor(ConsoleSpanExporter()))
    elif os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT") or os.getenv(
        "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT"
    ):
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import (
            OTLPSpanExporter,
        )

        provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)
    client = MongoClient(
        os.getenv(
            "MONGO_URL",
            "mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true",
        )
    )
    db = client[os.getenv("GREEN_GUIDE_DB", "green_guide")]
    if USE_MONGO:
        OBJECTS = db.privateObjects
    if args.evaluate:
        print(dump(evaluate(db, db.settings.find_one({"_id": "catalog"}))).decode())
    elif args.promote:
        if not 1 <= args.percent <= 100:
            p.error("--percent must be 1–100")
        print(dump(promote(db, args.promote, args.stage, args.percent)).decode())
    else:
        while True:
            relay(db)
            job = claim(db)
            if job:
                work(db, job)
            elif not args.once:
                time.sleep(0.6)
            if args.once:
                break


if __name__ == "__main__":
    main()
