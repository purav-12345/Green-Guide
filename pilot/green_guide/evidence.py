"""Recover source-located label claims and surface dated reviewed factors."""
from functools import lru_cache
import json
import re

from ._ocr import open_image, read_lines
from .catalog import DATA, products

FEATURE = {"id": "evidence", "title": "Extract evidence",
           "description": "Read a package or price tag and inspect the quoted evidence behind extracted fields.",
           "upload": True}
QUANTITY = re.compile(r"(?<![\d,\.])([\d]+(?:[,.]\d+)?)\s*(kg|ml|cl|g|l)\b", re.I)
EUR = re.compile(r"(?<![\d,\.])(?:(?:EUR|€)\s*(\d+[,.]\d{2})|(\d+[,.]\d{2})\s*(?:EUR|€)|(\d+)\s*€\s*(\d{2}))(?!\d)", re.I)
SPACED_EUR = re.compile(r"(?<![\d,.])(\d{1,3})\s+(\d{2})\s*€")
DECIMAL_ONLY = re.compile(r"^\s*(\d{1,3}[,.]\d{2})\s*$")


@lru_cache(maxsize=1)
def factors():
    return json.loads((DATA / "agribalyse_subset.json").read_text())


def example(product):
    return {"code": product["code"], "text": "Boisson à l’avoine 1 L\nPrix 2,29 €"}


def extract(lines):
    claims = []
    for i, line in enumerate(lines, 1):
        quote = line["text"]
        source = {"line": i, "quote": quote, "box": line.get("box")}
        for amount, unit in QUANTITY.findall(quote):
            claims.append({"field": "quantity", "value": float(amount.replace(",", ".")),
                           "unit": unit.lower(), "source": source, "status": "extracted"})
        price_matches = EUR.findall(quote)
        for leading, trailing, euros, cents in price_matches:
            value = leading or trailing or f"{euros}.{cents}"
            claims.append({"field": "observed_price", "value": round(float(value.replace(",", ".")) * 100),
                           "unit": "EUR cents", "source": source, "status": "extracted"})
        if not price_matches:
            for euros, cents in SPACED_EUR.findall(quote):
                claims.append({"field": "price_candidate", "value": int(euros) * 100 + int(cents),
                               "unit": "EUR cents", "source": source, "status": "needs_review"})
        guessed = DECIMAL_ONLY.fullmatch(quote)
        if guessed and not price_matches:
            claims.append({"field": "price_candidate", "value": round(float(guessed[1].replace(",", ".")) * 100),
                           "unit": "minor units; currency unknown", "source": source, "status": "needs_review"})
    return claims


def evidence_for(code):
    product = products().get(code)
    if not product:
        raise ValueError("Choose a product code from the catalog.")
    record = factors()["records"].get(str(product.get("food_code")))
    if not record:
        return {"category_factor": None, "source": product["source"], "scope": "Category factor unavailable"}
    return {"category_factor": record, "source": product["source"],
            "scope": "Agribalyse category estimate. Product-specific impact is unknown."}


def result(lines, code=None):
    return {"claims": extract(lines), "product_evidence": evidence_for(code) if code else None,
            "summary": "Extracted packaging claims retain their source. Review any ambiguous values."}


def run(payload):
    body = payload.get("text", "")
    if not isinstance(body, str) or len(body) > 12000:
        raise ValueError("Enter up to 12,000 characters of label text.")
    code = str(payload["code"]) if payload.get("code") else None
    if not body.strip() and not code:
        raise ValueError("Enter label text or select a product code.")
    return result([{"text": line} for line in body.splitlines()], code)


def run_upload(data):
    return result(read_lines(open_image(data), 11))
