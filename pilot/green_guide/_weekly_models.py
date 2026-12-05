"""Small portable model artifacts for repeat items and preference-aware substitutes."""
from functools import lru_cache
from math import exp
import json

from .catalog import DATA, family, location, millilitres, offers, products
from .substitutes import eligible_candidates, relevance


def item_features(baskets):
    positions = {}
    for index, basket in enumerate(baskets):
        for code in set(basket):
            positions.setdefault(code, []).append(index)
    cutoff = len(baskets)
    return {
        code: [len(seen), cutoff - 1 - seen[-1], len(seen) / cutoff,
               (seen[-1] - seen[0]) / (len(seen) - 1) if len(seen) > 1 else cutoff,
               sum(index >= cutoff - 4 for index in seen), cutoff]
        for code, seen in positions.items()
    }


@lru_cache(maxsize=4)
def artifact(name):
    return json.loads((DATA / name).read_text())


def sigmoid(x):
    return 1 / (1 + exp(-max(-40, min(40, x))))


def reorder_score(model, sample):
    score = model["intercept"]
    for tree in model["trees"]:
        node = 0
        while tree["left"][node] >= 0:
            node = tree["left"][node] if sample[tree["feature"][node]] <= tree["threshold"][node] else tree["right"][node]
        score += model["learning_rate"] * tree["value"][node]
    return sigmoid(score)


def predict_reorders(baskets):
    features = item_features(baskets)
    if not features:
        by_family = {}
        for (code, loc), offer in offers().items():
            kind = family(products()[code])
            if loc != location() or not kind or not millilitres(products()[code]):
                continue
            if kind not in by_family or offer["cents"] < by_family[kind][0]:
                by_family[kind] = (offer["cents"], code)
        return [{"code": code, "name": products()[code]["name"], "probability": None, "reason": "Public catalog staple"}
                for _, code in sorted(by_family.values())[:8]]
    model = artifact("weekly_reorder_model.json")
    ranked = sorted(((reorder_score(model, features[code]), code) for code in features if code in products()),
                    key=lambda x: (-x[0], x[1]))
    return [{"code": code, "name": products()[code]["name"], "probability": round(prob, 4),
             "reason": f"Appeared in {int(features[code][4])} of the last {min(len(baskets), 4)} recorded shops."}
            for prob, code in ranked[:10]]


def pair_features(original, alternative):
    x, y = millilitres(original), millilitres(alternative)
    a, b = set(original["labels"]), set(alternative["labels"])
    return [relevance(original, alternative),
            int(bool(family(original)) and family(original) == family(alternative)),
            min(x, y) / max(x, y) if x and y else 0,
            int(bool(original["brand"]) and original["brand"].casefold() == alternative["brand"].casefold()),
            len(a & b) / max(1, len(a | b))]


def pair_score(model, features):
    return sigmoid(model["intercept"] + sum(w * x for w, x in zip(model["weights"], features)))


def rank_candidates(code, store, preferences, mode="familiar"):
    if code not in products():
        raise ValueError("Choose a catalog variant.")
    if mode not in ("budget", "familiar", "pack"):
        raise ValueError("Choose budget, familiar, or pack.")
    original = products()[code]
    model = artifact("weekly_pair_model.json")
    rows = []
    for candidate in eligible_candidates(code, store, preferences["required_labels"]):
        if candidate["code"] in preferences["excluded_codes"]:
            continue
        other = products()[candidate["code"]]
        features = pair_features(original, other)
        compatibility = pair_score(model, features)
        preferred = bool(preferences["brand"] and preferences["brand"].casefold() in other["brand"].casefold())
        candidate["estimated_compatibility"] = round(compatibility, 4)
        candidate["preferred_brand"] = preferred
        candidate["pack_similarity"] = round(features[2], 4)
        candidate["ranking_mode"] = mode
        rows.append(candidate)
    if mode == "budget":
        rows.sort(key=lambda row: (row["cents_per_litre"], -row["estimated_compatibility"]))
    elif mode == "pack":
        rows.sort(key=lambda row: (-row["pack_similarity"], -row["estimated_compatibility"], row["cents_per_litre"]))
    else:
        rows.sort(key=lambda row: (not row["preferred_brand"], -row["estimated_compatibility"], row["cents_per_litre"]))
    return rows[:10]
