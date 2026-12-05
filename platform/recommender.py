"""Fit a small, deterministic implicit-feedback NMF model for opt-in shoppers."""

from datetime import datetime, timedelta, timezone

import numpy as np


WEIGHT = {"view": 1, "basket": 2, "favorite": 3}


def rank_interactions(events, target, limit=6):
    shoppers = sorted({event["owner"] for event in events})
    items = sorted({event["code"] for event in events})
    if target not in shoppers or len(shoppers) < 3 or len(items) < 3:
        return []
    user_index = {owner: index for index, owner in enumerate(shoppers)}
    item_index = {code: index for index, code in enumerate(items)}
    matrix = np.zeros((len(shoppers), len(items)))
    for row in events:
        matrix[user_index[row["owner"]], item_index[row["code"]]] += WEIGHT[row["kind"]]
    target_index = user_index[target]
    seen = matrix[target_index] > 0
    if not seen.any():
        return []
    # Use only products with observed interest from a shopper sharing an item with the target.
    neighbors = (matrix[:, seen] > 0).any(axis=1)
    neighbors[target_index] = False
    eligible = ~seen & (matrix[neighbors] > 0).any(axis=0)
    if not eligible.any():
        return []
    ratings = np.log1p(matrix)
    confidence = np.where(matrix > 0, 1 + ratings, 0.12)
    components = min(5, len(shoppers), len(items))
    rng = np.random.default_rng(43)
    users = rng.uniform(0.2, 1, (len(shoppers), components))
    products = rng.uniform(0.2, 1, (components, len(items)))
    for _ in range(45):
        users *= (
            (confidence * ratings)
            @ products.T
            / (((confidence * (users @ products)) @ products.T) + 0.06 * users + 1e-8)
        )
        products *= (
            users.T
            @ (confidence * ratings)
            / ((users.T @ (confidence * (users @ products))) + 0.06 * products + 1e-8)
        )
    predicted = users[target_index] @ products
    order = sorted(
        np.flatnonzero(eligible), key=lambda index: (-predicted[index], items[index])
    )
    return [items[index] for index in order[:limit]]


def recommend(db, owner):
    profile = db.shopperProfiles.find_one({"_id": owner, "personalization": True})
    if not profile:
        return {"status": "disabled", "codes": []}
    recent = datetime.now(timezone.utc) - timedelta(days=30)
    peers = {
        r["_id"]: r["consentVersion"]
        for r in db.shopperProfiles.find(
            {
                "personalization": True,
                "consentVersion": {"$type": "string"},
                "_id": {"$ne": owner},
            },
            {"consentVersion": 1},
        )
        .sort("updatedAt", -1)
        .limit(79)
    }
    target_rows = list(
        db.interactions.find(
            {
                "owner": owner,
                "consentVersion": profile.get("consentVersion"),
                "at": {"$gte": recent},
            }
        )
        .sort("at", -1)
        .limit(150)
    )
    peer_rows = list(
        db.interactions.find({"owner": {"$in": list(peers)}, "at": {"$gte": recent}})
        .sort("at", -1)
        .limit(2500)
    )
    # Only listed pack IDs can be recommended.
    rows = target_rows + [
        row for row in peer_rows if row.get("consentVersion") == peers[row["owner"]]
    ]
    codes = list({row["code"] for row in rows})
    listed = {
        r["_id"]
        for r in db.variants.find({"_id": {"$in": codes}, "listed": True}, {"_id": 1})
    }
    ranked = rank_interactions([row for row in rows if row["code"] in listed], owner)
    if ranked:
        return {"status": "personalized", "method": "implicit-nmf-v1", "codes": ranked}
    excluded = {row["code"] for row in target_rows}
    match = {"listed": True, "_id": {"$nin": list(excluded)}}
    if profile.get("families"):
        match["family"] = {"$in": profile["families"]}
    fallback = db.variants.find(match, {"_id": 1}).sort("name", 1).limit(6)
    return {
        "status": "explore",
        "method": "catalog-preferences",
        "codes": [item["_id"] for item in fallback],
    }
