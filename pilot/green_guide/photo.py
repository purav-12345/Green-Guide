"""Exact GTIN resolution and conservative OCR plus visual shortlist."""
from functools import lru_cache
from itertools import islice
import json
import re

from PIL import Image, ImageOps
import zxingcpp

from ._ocr import open_image, read_lines
from .catalog import DATA, location, millilitres, normalize, product_view, products

FEATURE = {"id": "photo", "title": "Identify a pack",
           "description": "Upload a pack photo or resolve a barcode. Ambiguous photos return a shortlist.",
           "upload": True}


def example(product):
    return {"barcode": product["code"]}


def valid_gtin(text):
    if not re.fullmatch(r"(?:\d{8}|\d{12,14})", text, flags=re.ASCII):
        return False
    return sum(int(n) * (1 if i % 2 == 0 else 3) for i, n in enumerate(reversed(text))) % 10 == 0


@lru_cache(maxsize=1)
def gtin_index():
    return {code.zfill(14): code for code in products() if valid_gtin(code)}


def resolve(code):
    if not valid_gtin(code):
        raise ValueError("Enter a valid EAN or UPC barcode, including its check digit.")
    match = gtin_index().get(code.zfill(14))
    return {"status": "matched" if match else "unknown",
            "method": "barcode", "product": product_view(match, location()) if match else None,
            "summary": "Exact catalog barcode matched." if match else "Barcode is outside this catalog."}


def descriptor(image):
    sample = ImageOps.fit(image, (32, 32)).convert("RGB")
    pixels = list(sample.getdata())
    blocks = []
    for y in range(0, 32, 8):
        for x in range(0, 32, 8):
            cells = [p for row in range(y, y + 8) for p in islice(pixels, row * 32 + x, row * 32 + x + 8)]
            blocks.extend(round(sum(pixel[c] for pixel in cells) / (64 * 255), 4) for c in range(3))
    gray = list(ImageOps.grayscale(sample).resize((9, 8), Image.Resampling.BILINEAR).getdata())
    edges = [int(gray[row * 9 + col] > gray[row * 9 + col + 1]) for row in range(8) for col in range(8)]
    return blocks + edges


def visual_similarity(left, right):
    color = sum(abs(a - b) for a, b in zip(left[:48], right[:48])) / 48
    texture = sum(abs(a - b) for a, b in zip(left[48:], right[48:])) / 64
    return 1 - (0.65 * color + 0.35 * texture)


@lru_cache(maxsize=1)
def gallery():
    return json.loads((DATA / "photo_gallery.json").read_text())["references"]


def text_features(item, scanned):
    target = set(normalize(f'{item["brand"]} {item["name"]}').split())
    overlap = len(scanned & target) / max(1, len(target))
    return overlap


def ranked(text, fingerprint=None):
    words = set(normalize(text).split())
    quantity = re.search(r"\b(\d+(?:[,.]\d+)?)\s*(ml|cl|l)\b", text.lower())
    amount = millilitres({"quantity": quantity[0]}) if quantity else None
    candidates = []
    for code, refs in gallery().items():
        item = products()[code]
        if amount and millilitres(item) and abs(amount - millilitres(item)) > 30:
            continue
        agreement = text_features(item, words)
        similarity = max(visual_similarity(fingerprint, ref["descriptor"]) for ref in refs) if fingerprint else 0
        if fingerprint is None and agreement == 0:
            continue
        score = 0.6 * agreement + 0.4 * similarity if fingerprint else agreement
        candidates.append((score, code, agreement, similarity))
    return sorted(candidates, key=lambda row: (-row[0], row[1]))[:3]


def classify(image):
    codes = {read.text for read in zxingcpp.read_barcodes(image) if valid_gtin(read.text)}
    if len(codes) == 1:
        return resolve(codes.pop())
    if len(codes) > 1:
        return {"status": "review", "method": "barcode", "candidates": [
            known for code in sorted(codes) if (known := resolve(code)["product"])
        ], "summary": "Several barcodes are visible. Photograph a single pack."}
    try:
        lines = read_lines(image, 11)
    except ValueError:
        lines = []
    text = "\n".join(line["text"] for line in lines)
    candidates = [{"product": product_view(code, location()), "score": round(score, 3),
                   "text_agreement": round(agreement, 3), "image_similarity": round(similarity, 3)}
                  for score, code, agreement, similarity in ranked(text, descriptor(image))]
    return {"status": "review", "method": "ocr_and_image", "candidates": candidates,
            "summary": "No exact barcode was read. Confirm the pack from this shortlist."}


def run(payload):
    return resolve(str(payload.get("barcode", "")))


def run_upload(data):
    return classify(open_image(data))
