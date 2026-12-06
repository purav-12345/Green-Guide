"""Evaluate exact displayed EUR price values on public annotated price-tag photos."""
import json
from green_guide.evidence import run_upload, factors
from green_guide.catalog import products
from public_assets import rows, asset, ROOT


def benchmark():
    manifest = json.loads((ROOT / "data/price_tag_benchmark.json").read_text())
    fixtures = manifest["cases"]
    available = {row["row_idx"]: row["row"] for row in rows(manifest["repository"], manifest["split"])}
    sample = []
    for fixture in fixtures:
        raw = available[fixture["row"]]
        if str(raw["image_id"]) != str(fixture["image_id"]):
            raise ValueError("Public price-tag row identities changed.")
        image, checksum = asset("price-tags", raw["image_id"], raw["image"]["src"])
        if checksum != fixture["sha256"]:
            raise ValueError("Public price-tag image checksum changed.")
        claims = run_upload(image)["claims"]
        predicted = {c["value"] for c in claims if c["field"] == "observed_price"}
        candidates = predicted | {c["value"] for c in claims if c["field"] == "price_candidate"}
        sample.append({**fixture, "predicted_eur_cents": sorted(predicted),
                       "review_candidates": sorted(candidates)})
    hits = sum(len(set(s["expected_eur_cents"]) & set(s["predicted_eur_cents"])) for s in sample)
    predicted = sum(len(s["predicted_eur_cents"]) for s in sample)
    expected = sum(len(s["expected_eur_cents"]) for s in sample)
    reviewed_hits = sum(len(set(s["expected_eur_cents"]) & set(s["review_candidates"])) for s in sample)
    return {"images": len(sample), "expected_prices": expected, "correct_prices": hits,
            "predicted_prices": predicted, "precision": round(hits / max(1, predicted), 3),
            "recall": round(hits / max(1, expected), 3),
            "f1": round(2 * hits / max(1, expected + predicted), 3),
            "recall_with_review_candidates": round(reviewed_hits / max(1, expected), 3),
            "catalog_products_with_mapped_category_factor": sum(
                str(p["food_code"]) in factors()["records"] for p in products().values()),
            "catalog_products": len(products()), "cases": sample,
            "evaluation_scope": "Small public train-split spot check. Repeated values on one tag are counted once."}


if __name__ == "__main__":
    print(json.dumps(benchmark(), indent=2))
