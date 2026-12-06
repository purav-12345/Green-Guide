import http.cookiejar
import json
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPCookieProcessor

root = sys.argv[1]
browser = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))


def request(path, data=None, headers=None, expect=200):
    req = Request(
        root + "/api/v1" + path,
        None if data is None else json.dumps(data).encode(),
        {"Content-Type": "application/json", "Origin": root, **(headers or {})},
    )
    try:
        with browser.open(req, timeout=12) as response:
            assert response.status == expect, (path, response.status, expect)
            return json.load(response)
    except HTTPError as error:
        assert error.code == expect, (path, error.code, expect, error.read())
        return json.load(error)


def wait(start):
    for _ in range(50):
        task = request("/jobs/" + start["id"])
        if task["status"] == "completed":
            return task["result"]
        assert task["status"] != "dead", task
        time.sleep(0.3)
    raise RuntimeError("Worker job did not finish")


assert request("/health")["ok"]
capabilities = request("/capabilities")
assert capabilities["uploads"] is False and capabilities["samples"] is True
assert request("/operations")["objectDriver"] == "private MongoDB objects"
revision = request("/basket")["revision"]
pack = wait(request("/jobs/sample/photo", {}, expect=202))["product"]
assert pack["code"] == "3564707117203"
claims = wait(request("/jobs/sample/document", {}, expect=202))["claims"]
assert any(
    row["field"] == "observed_price"
    and row["value"] == 229
    and row["source"]["page"] == 1
    for row in claims
)
assert request("/jobs/photo", {}, expect=403)["error"]
match = request("/catalog?q=" + pack["code"])["products"][0]
line = request(
    "/basket",
    {
        "revision": revision,
        "action": "set",
        "code": match["code"],
        "offerId": match["offer"]["_id"],
        "packs": 1,
    },
    {"Idempotency-Key": "hosted-smoke-key"},
)
assert request("/basket")["revision"] == line["revision"]
plan = wait(
    request(
        "/jobs/optimize", {"revision": line["revision"], "budget": 1000}, expect=202
    )
)
assert plan["total"] <= 1000 and plan["status"] == "optimal"
assert request("/basket/handoff", {"revision": line["revision"]})["items"]
print(
    root,
    "verified cookie persistence, catalog, basket, live worker barcode/PDF, raw upload block, CP-SAT, and handoff",
)
