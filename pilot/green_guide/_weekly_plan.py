"""Keep, swap or skip a line without overspending or double-counting pantry stock."""
from math import ceil
from datetime import date

from .catalog import location, millilitres, positive_int, product_view, products
from .optimizer import Choice, solve
from .evidence import evidence_for
from .substitutes import eligible_candidates


def pantry_for(state, code, today=None):
    contents = state["pantry"].get(code, {})
    expires = contents.get("expires")
    today = today or date.today().isoformat()
    return int(contents.get("ml", 0)) if not expires or expires >= today else 0


def plan(state, payload):
    budget = positive_int(payload.get("max_cents"), "max_cents", 1000000, allow_zero=True)
    store = location(payload.get("location"))
    goal = payload.get("goal", "lowest_cost")
    if goal not in ("lowest_cost", "fewest_changes"):
        raise ValueError("Choose lowest_cost or fewest_changes.")
    source = state["items"]
    if not 1 <= len(source) <= 12:
        raise ValueError("Plan between 1 and 12 list items.")
    if any(not row.get("code") for row in source):
        return {"status": "unresolved", "summary": "Choose catalog variants for each item before planning."}
    groups = []
    required = set(state["preferences"]["required_labels"])
    excluded = set(state["preferences"]["excluded_codes"])
    brand = state["preferences"]["brand"]
    for item in source:
        code, ml, locked = item["code"], item["ml"], item["locked"]
        original = products()[code]
        compatible = code not in excluded and required <= set(original["labels"])
        original_view = product_view(code, store)
        variants = [original_view] if compatible else []
        if not locked:
            variants += [candidate for candidate in eligible_candidates(code, store, required)
                         if candidate["code"] not in excluded]
            variants.sort(key=lambda candidate: candidate["brand"].casefold() != brand.casefold() if brand else False)
        available = pantry_for(state, code) if compatible else 0
        group = []
        if available >= ml:
            # Pantry fulfils the same essential product rather than authorizing a substitution.
            group.append(Choice("", 0, 0, False))
        for variant in variants:
            if variant["offer"] and variant["millilitres"]:
                packs = ceil(ml / variant["millilitres"])
                group.append(Choice(variant["code"], packs, packs * variant["offer"]["cents"], variant["code"] != code))
        groups.append(group)
    limit = positive_int(payload.get("max_changes", len(source)), "max_changes", len(source), allow_zero=True)
    status, selected = solve(groups, budget, limit, goal)
    result = {"status": status, "groups": groups, "budget": budget}
    if not selected:
        return {**result, "summary": "No plan found within the constraints and dated offers."}
    lines = []
    for item, choice in zip(source, selected):
        original = item["code"]
        picked = choice.code or original
        view = product_view(picked, store) if choice.code else None
        lines.append({
            "item_id": item["id"], "original": original, "code": picked,
            "action": "skip" if not choice.code else "swap" if choice.change else "keep",
            "name": products()[picked]["name"], "cents": choice.cents, "packs": choice.packs,
            "ml": item["ml"], "pack_ml": millilitres(products()[picked]), "offer": view["offer"] if view else None,
            "evidence": evidence_for(picked), "source": products()[picked]["source"],
        })
    return {**result, "lines": lines, "cost_cents": sum(row["cents"] for row in lines)}
