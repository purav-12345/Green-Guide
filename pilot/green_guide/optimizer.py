"""Whole-pack historical basket optimization with explicit evidence coverage."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from math import ceil

from ortools.sat.python import cp_model

from .catalog import location, positive_int, product_view, products
from .evidence import evidence_for
from .substitutes import eligible_candidates

FEATURE = {"id": "optimize", "title": "Optimize a basket",
           "description": "Keep the same beverage quantities while comparing whole-pack prices and locked items."}
GOALS = {"lowest_cost", "fewest_changes", "lower_estimated_carbon"}


@dataclass(frozen=True)
class Choice:
    code: str
    packs: int
    cents: int
    change: bool
    scenario_mg: tuple[int, ...] = ()


def example(product):
    return {"lines": [{"code": product["code"], "millilitres": 3000, "locked": False}],
            "max_cents": 1300, "goal": "lowest_cost"}


def density_scenarios(payload, goal):
    values = payload.get("density_scenarios_g_per_ml")
    if goal != "lower_estimated_carbon" or values is None:
        return ()
    if not isinstance(values, list) or not 1 <= len(values) <= 5:
        raise ValueError("Provide one to five density assumptions.")
    try:
        scenarios = tuple(Decimal(str(v)) for v in values)
    except InvalidOperation as error:
        raise ValueError("Densities must be numeric.") from error
    if any(not v.is_finite() or not Decimal(".1") <= v <= Decimal("2") for v in scenarios):
        raise ValueError("Density assumptions must be between 0.1 and 2 g/mL.")
    return scenarios


def footprint(code, volume, density):
    if not density:
        return ()
    row = evidence_for(code)["category_factor"]
    if not row:
        return ()
    factor = Decimal(str(row["climate_kg_co2e_per_kg"]))
    return tuple(round(1000 * factor * volume * value) for value in density)


def choices(lines, store, density):
    sets = []
    for item in lines:
        if not isinstance(item, dict):
            raise ValueError("Each basket line must be an object.")
        original = str(item.get("code", ""))
        if original not in products():
            raise ValueError("Each basket line must use a catalog code.")
        volume = positive_int(item.get("millilitres"), "millilitres", 50000)
        locked = item.get("locked", False)
        if type(locked) is not bool:
            raise ValueError("locked must be a boolean.")
        candidates = [product_view(original, store)]
        if not locked:
            candidates += list(eligible_candidates(original, store))
        original_impact = footprint(original, volume, density)
        group = []
        for view in candidates:
            if not view["offer"] or not view["millilitres"]:
                continue
            packs = ceil(volume / view["millilitres"])
            impact = footprint(view["code"], volume, density)
            if density and ((original_impact and not impact) or (not original_impact and view["code"] != original)):
                continue
            group.append(Choice(view["code"], packs, packs * view["offer"]["cents"], view["code"] != original,
                                tuple(a - b for a, b in zip(impact, original_impact))))
        sets.append(group)
    return sets


def solve(groups, budget, allowed_changes, goal):
    if any(not group for group in groups):
        return "infeasible", []
    model = cp_model.CpModel()
    flags = [[model.new_bool_var(f"line_{i}_choice_{j}") for j in range(len(group))]
             for i, group in enumerate(groups)]
    for group_flags in flags:
        model.add_exactly_one(group_flags)
    terms = [(choice, use) for group, group_flags in zip(groups, flags) for choice, use in zip(group, group_flags)]
    price = sum(choice.cents * use for choice, use in terms)
    changes = sum(int(choice.change) * use for choice, use in terms)
    model.add(price <= budget)
    model.add(changes <= allowed_changes)
    if goal == "lowest_cost":
        model.minimize(price * (len(groups) + 1) + changes)
    elif goal == "fewest_changes":
        model.minimize(changes * (budget + 1) + price)
    else:
        limit = sum(max(abs(m) for option in group for m in (option.scenario_mg or (0,))) for group in groups)
        worst_delta = model.new_int_var(-limit, limit, "worst_delta")
        scenario_count = max(len(choice.scenario_mg) for choice, _ in terms)
        for index in range(scenario_count):
            model.add(worst_delta >= sum((choice.scenario_mg[index] if choice.scenario_mg else 0) * use
                                         for choice, use in terms))
        model.minimize(worst_delta * (budget + 1) + price)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 1.5
    solver.parameters.num_search_workers = 1
    status = solver.solve(model)
    if status not in {cp_model.FEASIBLE, cp_model.OPTIMAL}:
        return ("infeasible" if status == cp_model.INFEASIBLE else "deadline"), []
    return ("optimal" if status == cp_model.OPTIMAL else "feasible"), [
        next(choice for choice, use in zip(group, group_flags) if solver.value(use))
        for group, group_flags in zip(groups, flags)]


def run(payload):
    store = location(payload.get("location"))
    budget = positive_int(payload.get("max_cents"), "max_cents", 1_000_000, allow_zero=True)
    goal = payload.get("goal", "lowest_cost")
    if not isinstance(goal, str) or goal not in GOALS:
        raise ValueError("Choose lowest_cost, fewest_changes, or lower_estimated_carbon.")
    lines = payload.get("lines")
    if not isinstance(lines, list) or not 1 <= len(lines) <= 12:
        raise ValueError("Use between 1 and 12 basket lines.")
    allowed = positive_int(payload.get("max_changes", len(lines)), "max_changes", len(lines), allow_zero=True)
    density = density_scenarios(payload, goal)
    groups = choices(lines, store, density)
    covered = sum(any(option.scenario_mg for option in group) for group in groups)
    improved_options = any(option.change and option.scenario_mg for group in groups for option in group)
    if goal == "lower_estimated_carbon" and (not covered or not improved_options):
        return {"status": "insufficient_evidence", "covered_lines": covered, "total_lines": len(lines),
                "summary": "A carbon plan needs comparable category factors for the original and a substitute plus explicit density assumptions."}
    status, selected = solve(groups, budget, allowed, goal)
    if not selected:
        message = "No feasible plan in this snapshot." if status == "infeasible" else "No plan was found before the deadline."
        return {"status": status, "summary": message}
    baseline = [next((choice for choice in group if not choice.change), None) for group in groups]
    scenario_delta = [sum(c.scenario_mg[i] for c in selected if c.scenario_mg) for i in range(len(density))]
    return {"status": status, "goal": goal, "location": store, "cost_cents": sum(c.cents for c in selected),
            "baseline_cents": sum(c.cents for c in baseline) if all(baseline) else None,
            "covered_lines": covered, "total_lines": len(lines), "changes": sum(c.change for c in selected),
            "estimated_category_delta_mg": scenario_delta or None, "density_assumptions_g_per_ml": [str(x) for x in density],
            "lines": [{"original_code": str(line["code"]), "millilitres": line["millilitres"],
                       "product": product_view(option.code, store), "packs": option.packs, "cents": option.cents}
                      for line, option in zip(lines, selected)],
            "summary": "Basket proposal based on dated offers. Check current prices and stock before purchasing."}
