"""Measure public receipt totals separately from synthetic catalog-line matching."""
import json
import random
from urllib.parse import urlsplit

from green_guide._ocr import open_image, read_lines
from green_guide.catalog import DATA, family, location, offers, products
from green_guide.receipt import receipt_total, run
from public_assets import asset, rows


def integer(value):
    return int("".join(char for char in value if char.isdigit()))


def benchmark():
    repository = "naver-clova-ix/cord-v2"
    cases = []
    for item in rows(repository, "test", length=12):
        row = item["row"]
        expected = json.loads(row["ground_truth"])["gt_parse"].get("total", {}).get("total_price")
        if not expected:
            continue
        url = row["image"]["src"]
        image, sha = asset("cord-test", item["row_idx"], url)
        predicted = receipt_total([line["text"] for line in read_lines(open_image(image))], "IDR")
        cases.append({"row": item["row_idx"], "expected_idr": integer(expected), "predicted_idr": predicted,
                      "image_sha256": sha, "source": urlsplit(url)._replace(query="").geturl()})
    randomizer = random.Random(66)
    store = location()
    catalog = sorted(code for code, loc in offers() if loc == store and family(products()[code]))
    synthetic = []
    for i in range(18):
        planned = randomizer.sample(catalog, 4)
        chosen = randomizer.sample(planned, 3)
        abbreviate = i % 3 != 0
        lines = []
        for code in chosen:
            name = products()[code]["name"]
            label = " ".join(word[:6] for word in name.split()) if abbreviate else name
            cents = offers()[code, store]["cents"]
            lines.append(f"{label} {cents / 100:.2f}")
        lines.append("UNRELATED FLOWER 1.99")
        expected = chosen + [None]
        actual = run({"lines": lines, "planned": planned, "location": store})
        predictions = [row["suggested"]["code"] if row["suggested"] else None for row in actual["rows"]]
        synthetic.append({"lines": lines, "planned": planned, "expected": expected, "predictions": predictions})
    (DATA / "receipt_benchmark.json").write_text(json.dumps({
        "cord": {"source": f"https://huggingface.co/datasets/{repository}/tree/7f0115a4b758a71d6473b8d085751692da2fef98",
                 "split": "test", "license": "CC BY 4.0", "cases": [
                     {k: v for k, v in c.items() if k != "predicted_idr"} for c in cases]},
        "synthetic": [{k: v for k, v in c.items() if k != "predictions"} for c in synthetic],
    }, ensure_ascii=False, indent=2) + "\n")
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
