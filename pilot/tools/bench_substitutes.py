"""Measure ranking and hard constraints on reviewed public-record scenarios."""
from math import ceil
import json
from time import perf_counter
from green_guide.catalog import DATA, offers, product_view
from green_guide.substitutes import run


def benchmark():
    cases = json.loads((DATA / "substitute_cases.json").read_text())["cases"]
    positives = [case for case in cases if case["allowed"]]
    target_count = sum(len(case["allowed"]) for case in positives)
    hits = baseline_hits = recovered = violations = empty = 0
    latencies = []
    for case in cases:
        started = perf_counter()
        rows = run(case)["substitutes"]
        latencies.append((perf_counter() - started) * 1000)
        codes = [row["code"] for row in rows]
        allowed = set(case["allowed"])
        hits += bool(allowed.intersection(codes[:3]))
        recovered += len(allowed.intersection(codes))
        violations += len(set(codes) - allowed)
        empty += not allowed and not codes
        baseline = sorted(
            (product_view(code, store) for code, store in offers()
             if store == case["location"] and code != case["code"]),
            key=lambda item: (item["offer"]["cents"], item["code"]),
        )
        baseline_hits += bool(allowed.intersection(row["code"] for row in baseline[:3]))
    return {
        "cases": len(cases), "positive_cases": len(positives),
        "acceptable_top3": hits / len(positives), "price_only_acceptable_top3": baseline_hits / len(positives),
        "reviewed_candidate_recall_at_10": recovered / target_count,
        "out_of_policy_results": violations, "correct_empty_cases": empty,
        "p95_ms_local_in_process": round(sorted(latencies)[ceil(0.95 * len(latencies)) - 1], 2),
        "evaluation_scope": "Small project-authored policy suite on real records. It does not measure shopper acceptance.",
    }


if __name__ == "__main__":
    print(json.dumps(benchmark(), indent=2))
