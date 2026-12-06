"""Real route tests and deterministic weekly workflow benchmark cases."""
import itertools
import json
from math import ceil
from time import perf_counter
from datetime import date, timedelta
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image
import zxingcpp

from green_guide.app import create_app
from green_guide.catalog import DATA
from green_guide._weekly_extras import interpret
from green_guide._weekly_plan import plan

OAT = "3229820792132"
VANILLA = "3229820804217"
SOY = "3564707095723"
UNKNOWN = "5901234123457"


def scenario(action, expected):
    response = action
    if response.status_code != expected:
        raise AssertionError(f"Expected {expected}, got {response.status_code}: {response.get_json()}")
    return response.get_json()


def make_shelf(codes):
    image = Image.new("RGB", (1100, 630), "white")
    for index, code in enumerate(codes):
        barcode = zxingcpp.write_barcode(zxingcpp.BarcodeFormat.EAN13, code, 430, 150, 10)
        patch = Image.frombytes("L", (barcode.shape[1], barcode.shape[0]), bytes(barcode)).convert("RGB")
        image.paste(patch, (50 + index % 2 * 510, 65 + index // 2 * 210))
    stream = BytesIO()
    image.save(stream, "PNG")
    stream.seek(0)
    return stream


def active(client):
    return scenario(client.post("/api/weekly/start", json={}), 200)["households"][0]["id"]


def get(client, path):
    return scenario(client.get("/api/weekly" + path), 200)


def update(client, space, path, expected=200, **data):
    if "revision" not in data:
        data["revision"] = get(client, f"/households/{space}")["revision"]
    return scenario(client.post(f"/api/weekly/households/{space}{path}", json=data), expected)


def relay(client, route, data, expected=200):
    return scenario(client.post("/api/weekly" + route, json=data), expected)


def run_benchmark():
    metrics = {}
    with TemporaryDirectory() as directory:
        app = create_app()
        app.config.update(TESTING=True, WEEKLY_DB=str(Path(directory) / "weekly.sqlite"))
        guest, member, outside, restored = (app.test_client() for _ in range(4))
        space = active(guest)
        active(member)
        scenario(outside.get(f"/api/weekly/households/{space}"), 401)
        update(guest, space, "/items", lines=f"{OAT}\nPick a snack")
        typed = get(guest, f"/households/{space}")
        assert len(typed["items"]) == 2 and typed["items"][1]["code"] is None
        unresolved = update(guest, space, "/plan", max_cents=1000)
        assert unresolved["status"] == "unresolved"
        update(guest, space, "/items", type="remove", item_id=typed["items"][1]["id"])
        share = relay(guest, "/shares", {"code": OAT, "household": "Private text", "budget": 1200})["share"]
        public = get(outside, f"/shares/{share}")
        assert set(public) == {"original", "substitutes", "price_basis"} and "Private text" not in json.dumps(public)
        assert public["original"]["code"] == OAT
        token = relay(guest, "/account", {})["recovery_key"]
        assert relay(restored, "/restore", {"recovery_key": token})["households"][0]["id"] == space
        metrics["guest_and_share"] = {"typed_lines_added": len(typed["items"]), "public_comparison_views_verified": 1,
                                      "private_fields_leaked": 0, "restore_on_second_browser_verified": True}
        invitation = update(guest, space, "/invite")["invite"]
        assert relay(member, "/join", {"invite": invitation})["id"] == space
        relay(member, "/join", {"invite": invitation}, 404)
        assert get(member, f"/households/{space}")["members"] == 2
        update(member, space, "/items", type="add", item={"code": VANILLA, "ml": 1000, "locked": True})
        stale = get(member, f"/households/{space}")["revision"]
        update(guest, space, "/pantry", code=OAT, ml=1000, expires=(date.today() + timedelta(days=2)).isoformat())
        update(member, space, "/items", 409, revision=stale, type="add", item={"code": SOY})
        update(member, space, "/preferences", 403, brand="Private")
        active(outside)
        scenario(outside.get(f"/api/weekly/households/{space}"), 404)
        proposal = update(guest, space, "/plan", max_cents=2000)
        assert proposal["cost_cents"] <= 2000
        assert {line["action"] for line in proposal["lines"]} == {"skip", "keep"}
        assert next(line for line in proposal["lines"] if line["original"] == VANILLA)["code"] == VANILLA
        update(guest, space, "/approve", 403, decision="accept")
        accepted = update(member, space, "/approve", decision="accept")["history_id"]
        metrics["household"] = {"valid_collaborative_approvals": 1, "forbidden_self_approvals_rejected": 1,
                                "stale_edits_rejected": 1, "invite_replays_rejected": 1,
                                "protected_role_and_cross_household_checks": 2}
        metrics["pantry"] = {"covered_items_skipped": 1, "locked_product_preserved": 1,
                             "counterfactual_millilitres_of_duplicate_purchase_avoided": 1000}
        metrics["planner"] = {"scenario_budget_cents": 2000, "scenario_cost_cents": proposal["cost_cents"],
                              "budget_violations": 0, "covered_items_skipped": 1}
        for _ in range(2):
            relay(member, f"/history/{accepted}/purchase", {})
        purchased = [event for event in get(member, "/history")["events"] if event["kind"] == "bought"]
        assert len(purchased) == 1
        assert {e["kind"] for e in get(guest, "/history")["events"]} == {"planned"}
        relay(guest, f"/history/{accepted}/purchase", {}, 404)
        assert get(member, f"/households/{space}/recommendations")["suggestions"][0]["code"] == VANILLA
        metrics["history"] = {"purchase_records_after_retry": 1, "unauthorized_reads_or_writes_succeeded": 0,
                              "distinct_purchased_variants_used_for_reorder": 1}
        preview = update(member, space, "/intent", text="Make that two packs")
        version = get(member, f"/households/{space}")["revision"]
        assert preview["type"] == "edit"
        assert version == get(member, f"/households/{space}")["revision"]
        relay(guest, f"/households/{space}/intent/confirm", {"confirmation": preview["confirmation"]}, 404)
        relay(member, f"/households/{space}/intent/confirm", {"confirmation": preview["confirmation"]})
        relay(member, f"/households/{space}/intent/confirm", {"confirmation": preview["confirmation"]}, 404)
        final = get(member, f"/households/{space}")
        assert final["items"][0]["ml"] == 2000 and final["items"][0]["locked"]
        response = scenario(member.post(f"/api/weekly/households/{space}/shelf",
                                        data={"image": (make_shelf([VANILLA, OAT, UNKNOWN]), "shelf.png")}), 200)
        matches = response["matches"]
        assert {"on_list", "alternative", "unknown"} <= {entry["status"] for entry in matches}
        assert all(entry["requires_confirmation"] for entry in matches)
        metrics["shelf"] = {"generated_shelves": 1, "visible_barcodes": 3, "located_candidates": len(matches),
                             "correct_list_matches": 1, "unknown_barcode_false_accepts": 0,
                             "ground_truth": "Two public catalog barcodes and one outside catalog rendered into a synthetic shelf."}
        watch = update(member, space, "/alerts", code=VANILLA, target_cents_per_l=9999)
        assert len(watch["watches"]) == 1
        metrics["watch_api"] = {"watch_persisted": len(get(member, f"/households/{space}/alerts")["watches"])}
        update(member, space, "/plan", max_cents=2000)
        undoable = update(guest, space, "/approve", decision="accept")["history_id"]
        before_undo = get(guest, f"/households/{space}")["revision"]
        relay(guest, f"/history/{undoable}/undo", {"revision": before_undo})
        relay(guest, f"/history/{undoable}/purchase", {}, 409)
        metrics["history"]["successful_test_undos"] = 1
        metrics["history"]["purchases_on_undone_plan_rejected"] = 1
    return metrics


def comparative_cases():
    base = {"items": [{"id": "a", "code": OAT, "ml": 1000, "locked": False},
                      {"id": "b", "code": VANILLA, "ml": 1000, "locked": True}],
            "preferences": {"required_labels": [], "excluded_codes": [], "brand": ""}}
    values = []
    for count in range(18):
        state = {**base, "pantry": {OAT: {"ml": 1000}} if count % 2 else {}}
        budget = 200 + count * 35
        started = perf_counter()
        a = plan(state, {"max_cents": budget})
        elapsed = (perf_counter() - started) * 1000
        possible = [sum(choice.cents for choice in combo) for combo in itertools.product(*a["groups"])
                    if sum(choice.cents for choice in combo) <= budget]
        b = plan({**state, "pantry": {}}, {"max_cents": budget})
        values.append({"budget_cents": budget, "result": a["status"], "cost_cents": a.get("cost_cents"),
                       "matches_exhaustive": a.get("cost_cents") == (min(possible) if possible else None),
                       "plan_ms": round(elapsed, 3),
                       "without_pantry_cents": b.get("cost_cents"),
                       "skip": sum(line["action"] == "skip" for line in a.get("lines", [])),
                       "locked_violation": any(line["original"] == VANILLA and line["code"] != VANILLA for line in a.get("lines", []))})
    good = [r for r in values if r["cost_cents"] is not None]
    common = [r for r in good if r["without_pantry_cents"] is not None]
    return {"cases": len(values), "feasible": len(good), "budget_violations": sum(r["cost_cents"] > r["budget_cents"] for r in good),
            "locked_violations": sum(r["locked_violation"] for r in good),
            "total_skips": sum(r["skip"] for r in good),
            "shared_feasible_plan_count": len(common), "matches_exhaustive": sum(r["matches_exhaustive"] for r in values),
            "local_p95_plan_ms": sorted(r["plan_ms"] for r in values)[ceil(.95 * len(values))-1],
            "combined_historical_plan_cost_delta_cents": sum(r["cost_cents"] - r["without_pantry_cents"] for r in common),
            "records": values}


def intent_cases():
    rows = [{"id": "a", "name": "Oat drink", "code": VANILLA}, {"id": "b", "name": "Soy drink", "code": SOY}]
    cases = [
        ("Make that two packs", "a", "edit", {"ml": 2000}),
        ("Passe à deux briques", "a", "edit", {"ml": 2000}),
        ("Set oat drink to 750 mL", None, "edit", {"ml": 750}),
        ("Set oat drink to 1.5 L", None, "edit", {"ml": 1500}),
        ("Keep the original", "b", "edit", {"locked": True}),
        ("Déverrouille soy drink", None, "edit", {"locked": False}),
        ("Show me a cheaper plan under €12", None, "request_plan", {"max_cents": 1200, "goal": "lowest_cost"}),
        ("Optimiser sous 9,50 EUR", None, "request_plan", {"max_cents": 950, "goal": "lowest_cost"}),
        ("Make that two packs", None, "clarify", None),
        ("Optimize the plan", None, "clarify", None),
        ("Optimize between €5 and €15", None, "clarify", None),
        ("Set oat drink to zero packs", None, "clarify", None),
    ]
    results = []
    for query, selected, expected, arguments in cases:
        output = interpret(query, rows, selected)
        correct = output["type"] == expected and (arguments is None or output.get("item", output.get("plan_request")) == arguments)
        results.append({"query": query, "expected": expected, "actual": output["type"], "exact": correct})
    return {"cases": len(results), "action_and_arguments_exact": sum(case["exact"] for case in results),
            "expected_clarifications": sum(case["expected"] == "clarify" for case in results), "records": results}


class WeeklyTests(unittest.TestCase):
    def test_workflow(self):
        self.assertEqual(run_benchmark()["household"]["valid_collaborative_approvals"], 1)

    def test_plan_replay(self):
        comparison = comparative_cases()
        self.assertEqual(comparison["locked_violations"], 0)
        self.assertEqual(comparison["budget_violations"], 0)
        self.assertGreater(comparison["total_skips"], 0)

    def test_intents(self):
        results = intent_cases()
        self.assertEqual(results["action_and_arguments_exact"], results["cases"])


if __name__ == "__main__":
    report = run_benchmark()
    report["planner_replay"] = comparative_cases()
    report["intent"] = intent_cases()
    report["scope"] = "Functional API scenarios and replay, not live shopper outcomes."
    (DATA.parent / "reports/weekly_workflow.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({k: {a:b for a,b in v.items() if a!="records"} for k,v in report.items() if isinstance(v,dict)}, indent=2))
