"""Seeded basket replay over real historical prices and synthetic demand."""
import itertools
import json
from math import ceil
import random
from time import perf_counter

from green_guide.catalog import DATA, family, location, offers, products
from green_guide.optimizer import choices, solve


def benchmark():
    store = location()
    codes = sorted(code for code, name in offers() if name == store and family(products()[code]))
    generator = random.Random(42)
    outcomes, specifications = [], []
    for i in range(60):
        lines = [{"code": generator.choice(codes), "millilitres": generator.choice((750, 1000, 2500)),
                  "locked": generator.random() < .25} for _ in range(2 + i % 3)]
        groups = choices(lines, store, ())
        if any(not g for g in groups):
            continue
        allowed = min(len(lines), i % 3)
        baseline = [next((c for c in group if not c.change), None) for group in groups]
        if not all(baseline):
            continue
        original_price = sum(c.cents for c in baseline)
        budget = max(0, original_price + (-300, -120, 0, 150)[i % 4])
        # Assign each line a local upfront-price preference without spending the shared change allowance globally.
        greedy = list(baseline)
        changed = 0
        for index, group in enumerate(groups):
            candidate = min(group, key=lambda c: (c.cents, c.change))
            if candidate.change and changed < allowed:
                greedy[index] = candidate
                changed += 1
        greedy_price = sum(c.cents for c in greedy)
        start = perf_counter()
        status, solution = solve(groups, budget, allowed, "lowest_cost")
        elapsed = (perf_counter() - start) * 1000
        lows = [sum(c.cents for c in items) for items in itertools.product(*groups)
                if sum(c.change for c in items) <= allowed and sum(c.cents for c in items) <= budget]
        total = sum(c.cents for c in solution) if solution else None
        specifications.append({"location": store, "lines": lines, "max_changes": allowed, "max_cents": budget})
        outcomes.append({"status": status, "budget": budget, "solver_cents": total,
                         "greedy_cents": greedy_price if greedy_price <= budget else None,
                         "matches_exhaustive": (min(lows) if lows else None) == total,
                         "violation": bool(solution and (total > budget or sum(c.change for c in solution) > allowed)),
                         "ms": round(elapsed, 3)})
    (DATA / "optimizer_cases.json").write_text(json.dumps({"seed": 42, "cases": specifications}, indent=2) + "\n")
    n = len(outcomes)
    return {"baskets": n, "solver_feasible": sum(r["solver_cents"] is not None for r in outcomes),
            "greedy_feasible": sum(r["greedy_cents"] is not None for r in outcomes),
            "matches_exhaustive": sum(r["matches_exhaustive"] for r in outcomes),
            "constraint_violations": sum(r["violation"] for r in outcomes),
            "total_extra_savings_cents_on_common_feasible_baskets": sum(
                r["greedy_cents"] - r["solver_cents"] for r in outcomes
                if r["greedy_cents"] is not None and r["solver_cents"] is not None),
            "p95_ms_local": sorted(r["ms"] for r in outcomes)[ceil(.95 * n) - 1],
            "actual_purchases_or_environmental_savings": None, "cases": outcomes}


if __name__ == "__main__":
    print(json.dumps(benchmark(), indent=2))
