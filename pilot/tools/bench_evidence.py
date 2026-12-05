"""Evaluate exact displayed EUR price values on public annotated price-tag photos."""
import json
from urllib.parse import urlsplit
from green_guide.evidence import run_upload, factors
from green_guide.catalog import products
from public_assets import rows, asset, ROOT


def benchmark():
    repository = "openfoodfacts/price-tag-extraction"
    sample = []
    for item in rows(repository, "train"):
        raw = item["row"]
        if not raw.get("output"):
            continue
        output = json.loads(raw["output"]) if isinstance(raw["output"], str) else raw["output"]
        target = {round(entry["price"] * 100) for entry in output.get("prices", [])
                  if entry.get("currency") == "EUR" and not entry.get("uncertain")}
        if not target:
            continue
        url = raw["image"]["src"]
        image, checksum = asset("price-tags", raw["image_id"], url)
        claims = run_upload(image)["claims"]
        predicted = {c["value"] for c in claims if c["field"] == "observed_price"}
        candidates = predicted | {c["value"] for c in claims if c["field"] == "price_candidate"}
        sample.append({"row": item["row_idx"], "image_id": raw["image_id"],
                       "source": urlsplit(url)._replace(query="").geturl(), "sha256": checksum,
                       "expected_eur_cents": sorted(target), "predicted_eur_cents": sorted(predicted), "review_candidates": sorted(candidates)})
        if len(sample) == 12:
            break
    (ROOT / "data/price_tag_benchmark.json").write_text(json.dumps(
        {"repository": repository, "split": "train", "selection": "first 12 EUR-tag rows among rows 0 through 29",
         "cases": [{k: v for k, v in case.items() if k not in {"predicted_eur_cents", "review_candidates"}} for case in sample]},
        indent=2) + "\n")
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
