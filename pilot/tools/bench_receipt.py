"""Measure public receipt totals separately from synthetic catalog-line matching."""
import json

from green_guide._ocr import open_image, read_lines
from green_guide.catalog import DATA, location
from green_guide.receipt import receipt_total, run
from public_assets import asset, rows



def benchmark():
    manifest = json.loads((DATA / "receipt_benchmark.json").read_text())
    corpus = manifest["cord"]
    repository = "naver-clova-ix/cord-v2"
    available = {row["row_idx"]: row["row"] for row in rows(repository, corpus["split"], length=12)}
    cases = []
    for fixture in corpus["cases"]:
        url = available[fixture["row"]]["image"]["src"]
        image, sha = asset("cord-test", fixture["row"], url)
        if sha != fixture["image_sha256"]:
            raise ValueError("Public CORD image checksum changed.")
        predicted = receipt_total([line["text"] for line in read_lines(open_image(image))], "IDR")
        cases.append({**fixture, "predicted_idr": predicted})
    synthetic = []
    for case in manifest["synthetic"]:
        actual = run({"lines": case["lines"], "planned": case["planned"], "location": location()})
        predictions = [row["suggested"]["code"] if row["suggested"] else None for row in actual["rows"]]
        synthetic.append({**case, "predictions": predictions})
    records = [pair for case in synthetic for pair in zip(case["expected"], case["predictions"], strict=True)]
    correct = sum(a is not None and a == b for a, b in records)
    expected_count = sum(a is not None for a, _ in records)
    proposed_count = sum(b is not None for _, b in records)
    return {"synthetic_line_precision": round(correct / max(1, proposed_count), 3),
            "synthetic_line_recall": round(correct / max(1, expected_count), 3),
            "public_cord_receipts": len(cases), "public_cord_exact_total_count": sum(c["expected_idr"] == c["predicted_idr"] for c in cases),
            "synthetic_line_count": len(records), "synthetic_expected_matches": expected_count,
            "synthetic_proposed_matches": proposed_count,
            "synthetic_correct_matches": correct,
            "synthetic_unrelated_rejected": sum(a is None and b is None for a, b in records),
            "synthetic_unrelated_total": sum(a is None for a, _ in records),
            "cord_cases": cases, "synthetic_cases": synthetic,
            "scope": "Public CORD tests total extraction; synthetic grocery lines test entity assignment. There is no observed purchase conversion."}


if __name__ == "__main__":
    print(json.dumps(benchmark(), ensure_ascii=False, indent=2))
