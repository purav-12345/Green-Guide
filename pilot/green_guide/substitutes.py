"""Retrieve and rank eligible historical-offer substitutes."""
from difflib import SequenceMatcher
from .catalog import family, location, normalize, positive_int, product_view, products

FEATURE = {
    "id": "substitutes",
    "title": "Find substitutes",
    "description": "Compare the same beverage family using dated prices and verified product attributes.",
    "example": None,
}


def relevance(left, right):
    a, b = normalize(left["name"]), normalize(right["name"])
    words_a, words_b = set(a.split()), set(b.split())
    overlap = len(words_a & words_b) / max(1, len(words_a | words_b))
    return 0.55 * overlap + 0.45 * SequenceMatcher(None, a, b).ratio()


def eligible_candidates(code, store, required_labels=(), max_cents=None, cross_family=False):
    original = products().get(code)
    if not original:
        raise ValueError("Choose a product code from the catalog.")
    base_family = family(original)
    for candidate_code, candidate in products().items():
        if candidate_code == code:
            continue
        candidate_family = family(candidate)
        same_family = bool(base_family and base_family == candidate_family)
        if not same_family and not (cross_family and base_family and candidate_family):
            continue
        if not set(required_labels) <= set(candidate["labels"]):
            continue
        view = product_view(candidate_code, store)
        if not view["offer"] or not view["millilitres"]:
            continue
        if max_cents is not None and view["offer"]["cents"] > max_cents:
            continue
        view["same_family"] = same_family
        view["compatibility"] = round(relevance(original, candidate), 4)
        view["reasons"] = ["Same beverage family" if same_family else "Another plant beverage family",
                           "Dated store price and comparable pack volume"]
        yield view


def run(payload):
    store = location(payload.get("location"))
    code = str(payload.get("code", ""))
    required = payload.get("required_labels", [])
    if not isinstance(required, list) or len(required) > 12 or not all(isinstance(x, str) for x in required):
        raise ValueError("required_labels must be a list of up to 12 catalog label tags.")
    budget = payload.get("max_cents")
    if budget is not None:
        positive_int(budget, "max_cents", 100000, allow_zero=True)
    if type(payload.get("allow_other_families", False)) is not bool:
        raise ValueError("allow_other_families must be a boolean.")
    results = list(eligible_candidates(code, store, required, budget, payload.get("allow_other_families", False)))
    results.sort(key=lambda p: (not p["same_family"], p["cents_per_litre"], -p["compatibility"], p["code"]))
    return {"original": product_view(code, store), "substitutes": results[:10],
            "eligible_count": len(results), "availability": "unknown", "price_basis": "historical observations"}
