"""Compare review algorithms on a temporal public-price replay with simulated gaps."""
import collections
import hashlib
import json
from green_guide.active_learning import prioritize, validated_task
from green_guide.catalog import DATA, dataset


def benchmark():
    history = collections.defaultdict(list)
    held_out = collections.Counter()
    cutoff = "2026-11-01"
    for offer in dataset()["offers"]:
        if offer["date"] < cutoff:
            history[offer["code"]].append(f'observation-{offer["id"]}')
        else:
            held_out[offer["code"]] += 1
    tasks = []
    for code, blocked in history.items():
        seed = int(hashlib.sha256(code.encode()).hexdigest()[:4], 16)
        tasks.append({"id": f"{code}-identity", "kind": "missing_variant", "product_key": code,
                      "minutes": 2 + seed % 6, "blocked_decisions": blocked, "fixability": 1.0})
        if seed % 3 == 0:
            tasks.append({"id": f"{code}-alias", "kind": "duplicate_listing", "product_key": code,
                          "minutes": 1 + seed % 4, "blocked_decisions": blocked, "fixability": 1.0})
    tasks.sort(key=lambda task: hashlib.sha256(task["id"].encode()).hexdigest())
    budget = 35
    (DATA / "review_replay.json").write_text(json.dumps({
        "source": "catalog.json historical dated public price observations",
        "setup": "Each product with a pre-cutoff observation has a simulated gap. Duplicate tasks may resolve the same gap.",
        "cutoff": cutoff, "budget_minutes": budget, "tasks": tasks, "held_out_observations_by_code": dict(held_out),
    }, indent=2) + "\n")
    prepared = [validated_task(task) for task in tasks]
    result = {}
    for method in ("fifo", "demand", "marginal"):
        plan = prioritize(prepared, budget, method)
        corrected = {task["product_key"] for task in plan["selected"]}
        result[method] = {
            **plan, "future_observations_for_corrected_codes": sum(held_out[code] for code in corrected),
            "unique_codes_reviewed": len(corrected), "minutes_used": budget - plan["unused_minutes"],
        }
    return {"tasks": len(tasks), "budget_minutes": budget, "cutoff": cutoff, "methods": result,
            "scope": "Public dated price rows with deliberately masked variants. Observations proxy demand; no actual shoppers or reviewer time were measured."}


if __name__ == "__main__":
    print(json.dumps(benchmark(), indent=2))
