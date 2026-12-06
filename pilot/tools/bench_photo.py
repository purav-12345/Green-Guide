"""Compare barcode, OCR-only and OCR-plus-image on public product uploads."""
import json
import math
from time import perf_counter

from PIL import Image
import zxingcpp

from green_guide._ocr import open_image, read_lines
from green_guide.catalog import DATA, products
from green_guide.photo import descriptor, ranked, valid_gtin, classify
from public_assets import asset


def percentile(values, level):
    return sorted(values)[max(0, math.ceil(len(values) * level) - 1)] if values else None


def barcode_image(code):
    barcode = zxingcpp.write_barcode(zxingcpp.BarcodeFormat.EAN13, code, 550, 190, 12)
    return Image.frombytes("L", (barcode.shape[1], barcode.shape[0]), bytes(barcode)).convert("RGB")


def benchmark():
    gallery = json.loads((DATA / "photo_gallery.json").read_text())
    outcomes = []
    for sample in gallery["queries"]:
        code = sample["code"]
        content, sha = asset("pack-photos", f'{code}-{sample["image_id"]}', sample["url"])
        if sha != sample["sha256"]:
            raise ValueError("Public query image checksum changed.")
        start = perf_counter()
        image = open_image(content)
        decoded = {read.text for read in zxingcpp.read_barcodes(image) if valid_gtin(read.text)}
        text = "\n".join(line["text"] for line in read_lines(image, 11))
        ocr = [r[1] for r in ranked(text)]
        hybrid = [r[1] for r in ranked(text, descriptor(image))]
        outcomes.append({"code": code, "image_id": sample["image_id"],
                         "correct_barcode_read": code in decoded, "ocr_top3": code in ocr,
                         "hybrid_top3": code in hybrid, "hybrid_top1": bool(hybrid and code == hybrid[0]),
                         "ms": round((perf_counter() - start) * 1000, 2)})
    n = len(outcomes)
    manual_codes = list(gallery["references"])
    exact = sum(classify(barcode_image(code))["product"]["code"] == code for code in manual_codes)
    unknown_code = "5901234123457"
    assert unknown_code not in products()
    rejected = classify(barcode_image(unknown_code))["status"] == "unknown"
    return {"public_query_images": n, "gallery_variants": len(manual_codes),
            "barcode_only_correct": sum(x["correct_barcode_read"] for x in outcomes),
            "ocr_top3_correct": sum(x["ocr_top3"] for x in outcomes),
            "hybrid_top3_correct": sum(x["hybrid_top3"] for x in outcomes),
            "hybrid_top1_correct": sum(x["hybrid_top1"] for x in outcomes),
            "p95_ms_sequential_local": percentile([x["ms"] for x in outcomes], .95),
            "generated_known_barcodes": len(manual_codes), "correct_generated_known_barcodes": exact,
            "generated_unknown_barcode_rejected": rejected, "cases": outcomes,
            "evaluation_scope": "Small public different-upload split. Nonbarcode suggestions require confirmation. The unknown barcode test uses a generated image."}


if __name__ == "__main__":
    print(json.dumps(benchmark(), indent=2))
