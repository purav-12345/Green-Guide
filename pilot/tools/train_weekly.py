"""Train tiny portable baselines without redistributing private or full external tables."""
from collections import defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import statistics
import sys

import duckdb
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression

from green_guide._weekly_models import item_features, pair_features, pair_score, reorder_score
from green_guide.catalog import DATA, family, offers, products

PIN = "ff7fd3515d570a606635dfc263cf65216af57713"


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def households(order_file, prior_file):
    session = duckdb.connect()
    session.read_csv(str(order_file), header=True).create_view("all_orders")
    session.read_csv(str(prior_file), header=True).create_view("lines")
    return session.execute("""
        WITH sampled AS (
            SELECT user_id FROM all_orders WHERE eval_set='prior' AND user_id % 151 = 0
            GROUP BY user_id HAVING count(*) >= 4 ORDER BY user_id LIMIT 1000
        )
        SELECT o.user_id, o.order_number, list(l.product_id ORDER BY l.product_id)
        FROM all_orders o JOIN sampled s USING(user_id) JOIN lines l USING(order_id)
        GROUP BY 1,2 ORDER BY 1,2
    """).fetchall()


def train_reorder(orders_file, prior_file):
    baskets = defaultdict(list)
    for uid, _, basket in households(orders_file, prior_file):
        baskets[uid].append(basket)
    x, y, test = [], [], {}
    for uid, history in baskets.items():
        if (uid // 151) % 5 == 0:
            test[uid] = history
            continue
        for cutoff in list(range(2, len(history)))[-10:]:
            observed = item_features(history[:cutoff])
            truth = set(history[cutoff])
            x.extend(observed.values())
            y.extend(int(code in truth) for code in observed)
    model = GradientBoostingClassifier(n_estimators=35, max_depth=2, min_samples_leaf=50, random_state=13)
    model.fit(x, y)
    trees = [tree.tree_ for (tree,) in model.estimators_]
    artifact = {
        "source": f"https://huggingface.co/datasets/attik/Instacart-Market-Basket-Analysis/tree/{PIN}",
        "model": "GradientBoostingClassifier 35 depth-2 trees",
        "intercept": float(model._raw_predict_init(__import__("numpy").asarray(x[:1]))[0, 0]),
        "learning_rate": model.learning_rate,
        "trees": [{"left": tree.children_left.tolist(), "right": tree.children_right.tolist(),
                   "feature": tree.feature.tolist(), "threshold": tree.threshold.tolist(),
                   "value": tree.value[:, 0, 0].tolist()} for tree in trees],
    }
    scores = defaultdict(list)
    brier = []
    for history in test.values():
        known = item_features(history[:-1])
        truth = set(history[-1]) & set(known)
        probabilities = {code: reorder_score(artifact, row) for code, row in known.items()}
        brier += [(probability - (code in truth)) ** 2 for code, probability in probabilities.items()]
        if not truth:
            continue
        ranked = {
            "repeat_last": history[-2][:10],
            "frequency": sorted(known, key=lambda code: (-known[code][0], known[code][1], code))[:10],
            "gradient_boosted": sorted(known, key=probabilities.get, reverse=True)[:10],
        }
        for name, predictions in ranked.items():
            hits = len(set(predictions) & truth)
            scores[name].append((hits / len(truth), hits / max(1, len(predictions))))
    metrics = {"source": artifact["source"], "train_households": len(baskets) - len(test), "test_households": len(test),
               "test_households_with_repeat_targets": len(scores["gradient_boosted"]), "train_candidates": len(x),
               "gradient_boosted_candidate_brier": round(statistics.mean(brier), 4),
               "test_scope": "One last prior order per held-out household; only previously purchased targets count.",
               "models": {name: {"recall_at_10": round(statistics.mean(row[0] for row in fields), 4),
                                 "precision_among_returned_at_10": round(statistics.mean(row[1] for row in fields), 4)}
                          for name, fields in scores.items()}}
    dump(DATA / "weekly_reorder_model.json", artifact)
    return metrics


def train_pairs():
    evaluations = [row for row in json.loads((DATA / "substitute_cases.json").read_text())["cases"] if row["allowed"]]
    test_families = {family(products()[row["code"]]) for row in evaluations}
    training_codes = [code for code, row in products().items() if family(row) and family(row) not in test_families]
    pool = [row for row in products().values() if family(row) and family(row) not in test_families]
    examples = [(pair_features(products()[code], row), int(family(products()[code]) == family(row)))
                for code in training_codes for row in pool if code != row["code"]]
    estimator = LogisticRegression(random_state=13).fit([x for x, _ in examples], [y for _, y in examples])
    model = {"weights": estimator.coef_[0].tolist(), "intercept": float(estimator.intercept_[0]),
             "training_label": "Weak catalog label: compatible beverage families; reviewed oat and soy held out."}
    dump(DATA / "weekly_pair_model.json", model)
    top, cheap, recalls = 0, 0, []
    for eval in evaluations:
        from green_guide.substitutes import eligible_candidates
        original = products()[eval["code"]]
        candidates = list(eligible_candidates(eval["code"], eval["location"]))
        wanted = set(eval["allowed"])
        sorted_compat = sorted(candidates, key=lambda item: pair_score(model, pair_features(original, products()[item["code"]])), reverse=True)
        sorted_price = sorted(candidates, key=lambda item: item["cents_per_litre"])
        top += bool(wanted.intersection(item["code"] for item in sorted_compat[:3]))
        cheap += bool(wanted.intersection(item["code"] for item in sorted_price[:3]))
        recalls.append(len(wanted.intersection(item["code"] for item in sorted_compat[:20])) / len(wanted))
    return {"weak_training_pairs": len(examples), "held_out_families": sorted(test_families),
            "reviewed_queries": len(evaluations), "candidate_recall_at_20": round(statistics.mean(recalls), 4),
            "learned_acceptable_top3": top, "price_baseline_acceptable_top3": cheap,
            "scope": "Weak catalog supervision; small reviewed eligibility checks, no real preference labels."}


if __name__ == "__main__":
    orders, prior = map(Path, sys.argv[1:3])
    report = {"reorder": train_reorder(orders, prior), "substitutes": train_pairs()}
    for path in (orders, prior):
        with path.open("rb") as handle:
            report["reorder"][path.name + "_sha256"] = file_digest(handle, "sha256").hexdigest()
    dump(DATA.parent / "reports/weekly_models.json", report)
    print(json.dumps(report, indent=2))
