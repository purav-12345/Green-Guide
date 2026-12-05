"""API integration smoke. Run against dedicated test API and MongoDB instances."""

import http.cookiejar
import json
import os
import time
from datetime import datetime, timezone
from io import BytesIO
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPCookieProcessor

from PIL import Image
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
import zxingcpp

BASE = os.getenv("GREEN_GUIDE_SMOKE_URL", "http://127.0.0.1:5100")
KEY = os.environ["GREEN_GUIDE_OPS_TOKEN"]
TOKEN = {"Authorization": "Bearer " + KEY}
A = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))
B = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))


def request(path, body=None, headers=None, client=A, expected=200):
    data = json.dumps(body).encode() if isinstance(body, dict) else body
    head = {"Content-Type": "application/json", **(headers or {})}
    req = Request(BASE + "/api/v1" + path, data, head)
    try:
        with client.open(req, timeout=12) as rx:
            result = json.load(rx)
            assert rx.status == expected, (path, rx.status, result)
            return result
    except HTTPError as error:
        result = json.load(error)
        assert expected == error.code, (path, error.code, result)
        return result


def wait(job, terminal="completed"):
    for _ in range(60):
        state = request("/jobs/" + job["id"])
        if state["status"] in ("completed", "dead"):
            assert state["status"] == terminal, state
            return state
        time.sleep(0.45)
    raise RuntimeError(f"Job did not finish: {job}")


def poll_ops(predicate):
    for _ in range(60):
        report = request("/operations")
        if predicate(report):
            return report
        time.sleep(0.45)
    raise RuntimeError("Operations did not reach the requested state.")


def test_uploads(code):
    barcode = zxingcpp.create_barcode(code, zxingcpp.BarcodeFormat.EAN13)
    image = zxingcpp.write_barcode_to_image(barcode, 330)
    png = BytesIO()
    Image.frombytes("L", (image.shape[1], image.shape[0]), bytes(image)).save(
        png, format="PNG"
    )
    photo = request(
        "/jobs/photo", png.getvalue(), {"Content-Type": "image/png"}, expected=202
    )
    assert wait(photo)["result"]["product"]["code"] == code
    request("/jobs/" + photo["id"], client=B, expected=404)
    writer = PdfWriter()
    page = writer.add_blank_page(width=300, height=180)
    name = NameObject
    page[name("/Resources")] = DictionaryObject(
        {
            name("/Font"): DictionaryObject(
                {
                    name("/F1"): DictionaryObject(
                        {
                            name("/Type"): name("/Font"),
                            name("/Subtype"): name("/Type1"),
                            name("/BaseFont"): name("/Courier"),
                        }
                    )
                }
            )
        }
    )
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 14 Tf 10 100 Td (Boisson 1 L Prix 2,29 EUR) Tj ET")
    page.replace_contents(stream)
    pdf = BytesIO()
    writer.write(pdf)
    doc = request(
        "/jobs/document",
        pdf.getvalue(),
        {"Content-Type": "application/pdf"},
        expected=202,
    )
    claims = wait(doc)["result"]["claims"]
    assert any(
        c["field"] == "observed_price"
        and c["value"] == 229
        and c["source"]["page"] == 1
        for c in claims
    ), claims
    corrupt = request(
        "/jobs/photo",
        b"\x89PNG\r\n\x1a\ncorrupt",
        {"Content-Type": "image/png"},
        expected=202,
    )
    assert wait(corrupt, "dead")["attempts"] == 1
    assert any(
        job["id"] == corrupt["id"]
        for job in request("/operator/jobs", headers=TOKEN)["jobs"]
    )


def main():
    assert request("/health")["storage"] == "MongoDB"
    result = request("/catalog?family=oat&q=avoine")
    product = next(row for row in result["products"] if row["offer"] and row["ml"])
    code = product["code"]
    assert request("/catalog?q=" + code)["products"][0]["code"] == code
    test_uploads(code)
    assert request("/basket")["revision"] == 0
    snapshot = request("/compare/" + code)
    assert request("/compare/" + code)["cached"]
    row = {
        "revision": 0,
        "action": "set",
        "code": code,
        "offerId": product["offer"]["_id"],
        "packs": 1,
    }
    a = request("/basket", row, {"Idempotency-Key": "initial-basket"})
    replay = request("/basket", row, {"Idempotency-Key": "initial-basket"})
    assert a["revision"] == replay["revision"] == 1 and replay["replayed"]
    request("/basket", row, {"Idempotency-Key": "stale-test"}, expected=409)
    assert request("/basket", client=B)["lines"] == []
    planning = request("/jobs/optimize", {"revision": 1, "budget": 2000}, expected=202)
    assert (
        request("/jobs/optimize", {"revision": 1, "budget": 2000}, expected=202)["id"]
        == planning["id"]
    )
    request("/jobs/" + planning["id"], client=B, expected=404)
    plan = wait(planning)["result"]
    assert plan["status"] == "optimal" and plan["total"] <= 2000 and plan["lines"]
    request(
        "/basket",
        {"revision": 1, "action": "apply_plan", "job": planning["id"]},
        {"Idempotency-Key": "apply-plan"},
    )
    handoff = request("/basket/handoff", {"revision": 2})
    assert handoff["items"]
    evaluation = request(
        "/operator/evaluate", {"requestVersion": "smoke"}, TOKEN, expected=202
    )
    assert evaluation["status"] in ("queued", "running", "completed")
    ops = poll_ops(lambda r: bool(r["runs"]))
    assert all(g["passed"] for g in ops["runs"][0]["gates"])
    previous = handoff["items"][0]["price"]
    change = {
        "code": handoff["items"][0]["code"],
        "currency": "EUR",
        "location": snapshot["place"],
        "cents": previous + 25,
        "validAt": datetime.now(timezone.utc).isoformat(),
        "source": "https://example.com/integration-fixture",
        "stock": "unknown",
    }
    request("/operator/offers", {"offers": [change]}, TOKEN, expected=202)
    poll_ops(lambda r: r["offers"] > ops["offers"])
    assert (
        request("/basket/handoff", {"revision": 2}, expected=409)["details"]["offer"][
            "cents"
        ]
        == previous + 25
    )
    final = poll_ops(lambda r: any(i["_id"] == "handoff" for i in r["events"]))
    print(
        json.dumps(
            {
                "barcode_lookup": True,
                "cached_comparison": True,
                "idempotent_transaction": True,
                "stale_revision_409": True,
                "other_session_isolation": True,
                "durable_job_deduplication": True,
                "photo_barcode": True,
                "pdf_page_evidence": True,
                "invalid_upload_dead_letter": True,
                "solver_status": plan["status"],
                "offer_update_reconfirmation_409": True,
                "worker_relayed_events": final["events"],
                "evaluation_gates": ops["runs"][0]["gates"],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
