"""Deterministic bilingual shopping intent parsing with grounded tool results."""
from decimal import Decimal
import re

from .catalog import family, location, normalize, offers, product_view, products
from .evidence import evidence_for

FEATURE = {"id": "genie", "title": "Ask Green Genie",
           "description": "Ask a grocery question in English or French and see the filters and sources used."}
FAMILY_WORDS = {"oat": ("oat", "avoine"), "soy": ("soy", "soya", "soja"), "almond": ("almond", "amande"),
                "rice": ("rice", "riz"), "coconut": ("coconut", "coco"), "pea": ("pea", "pois")}
LABELS = {"en:organic": ("organic", "bio", "biologique"),
          "en:no-added-sugar": ("no added sugar", "sans sucres ajoutes"),
          "en:gluten-free": ("gluten free", "sans gluten")}
MONEY = re.compile(r"(?:(?:€|EUR)\s*(\d{1,4}(?:[,.]\d{1,2})?)|(\d{1,4}(?:[,.]\d{1,2})?)\s*(?:€|EUR))", re.I)
CODES = re.compile(r"(?<!\d)\d{8,14}(?!\d)")


def example(_product):
    return {"question": "Find oat drinks under €4 per litre."}


def parse(question):
    plain = normalize(question)
    padded = f" {plain} "
    families = [name for name, terms in FAMILY_WORDS.items() if any(f" {term} " in padded for term in terms)]
    labels = [tag for tag, terms in LABELS.items() if any(f" {term} " in padded for term in terms)]
    raw_amounts = [a or b for a, b in MONEY.findall(question)]
    budget = int(Decimal(raw_amounts[0].replace(",", ".")) * 100) if len(raw_amounts) == 1 else None
    per_litre = any(term in padded for term in (" per litre ", " per liter ", " au litre ", " par litre ")) or bool(
        re.search(r"/\s*l(?:\b|itre)", question, re.I))
    intent = "compare" if re.search(r"\b(compare|comparer|comparaison|versus|vs)\b", plain) else "find"
    if intent == "find" and any(term in padded for term in (" carbon ", " footprint ", " carbone ", " empreinte ")):
        intent = "evidence"
    result = {"intent": intent, "family": families[0] if len(families) == 1 else None,
              "max_cents": budget, "budget_basis": "per_litre" if per_litre else "per_pack",
              "required_labels": labels, "barcodes": list(dict.fromkeys(CODES.findall(question)))[:3]}
    if re.search(r"[$£]|\b(?:USD|GBP|INR)\b", question, re.I):
        return result, "The demo price snapshot is in EUR. Please enter your budget in EUR."
    if len(raw_amounts) > 1:
        return result, "Which EUR amount should I use as your spending limit?"
    if len(families) > 1 and intent != "compare":
        return result, "Which beverage family should I search first?"
    if any(term in padded for term in (" nut free ", " allergy ", " allergie ", " sans allergenes ")):
        return result, "I cannot verify that exclusion from this catalog. Please check the pack label."
    return result, None


def price_source(view):
    offer = view["offer"]
    return {"product": view["source"],
            "price": f"https://prices.openfoodfacts.org/api/v1/prices/{offer['id']}" if offer else None,
            "price_observed": offer["date"] if offer else None}


def run(payload):
    question = payload.get("question")
    if not isinstance(question, str) or not 1 <= len(question.strip()) <= 500:
        raise ValueError("Enter a question of 1–500 characters.")
    store = location(payload.get("location"))
    parsed, clarification = parse(question)
    base = {"filters": parsed, "location": store, "sources": []}
    if clarification:
        return {**base, "status": "clarify", "summary": clarification}
    codes = [code for code in parsed["barcodes"] if code in products()]
    if parsed["intent"] == "compare":
        if len(codes) != 2:
            return {**base, "status": "clarify", "summary": "Enter two product barcodes from the catalog."}
        views = [product_view(code, store) for code in codes]
        comparable = all(view["cents_per_litre"] is not None for view in views) and bool(
            views[0]["family"] and views[0]["family"] == views[1]["family"])
        cheaper = min(views, key=lambda view: view["cents_per_litre"]) if comparable else None
        summary = (f'{cheaper["name"]} has the lowest observed price per litre at this location.'
                   if cheaper else "A same-family price comparison requires both pack volumes and dated offers.")
        if cheaper and views[0]["cents_per_litre"] == views[1]["cents_per_litre"]:
            summary = "Both products have the same observed price per litre."
        return {**base, "status": "answered", "products": views, "sources": [price_source(v) for v in views],
                "comparison_available": bool(comparable), "summary": summary}
    if parsed["intent"] == "evidence":
        if len(codes) != 1:
            return {**base, "status": "clarify", "summary": "Enter one product barcode to check its assessment."}
        record = evidence_for(codes[0])
        factor = record["category_factor"]
        return {**base, "status": "answered" if factor else "insufficient_evidence",
                "product": product_view(codes[0], store), "assessment": record,
                "sources": [record["source"]] + ([factor["source"]] if factor else []),
                "summary": record["scope"]}
    if not parsed["family"]:
        return {**base, "status": "clarify", "summary": "Which beverage should I find? Try oat, soy or almond."}
    limit_key = "cents_per_litre" if parsed["budget_basis"] == "per_litre" else "cents"
    results = []
    for code, item in products().items():
        offer = offers().get((code, store))
        if family(item) != parsed["family"] or not offer or not set(parsed["required_labels"]) <= set(item["labels"]):
            continue
        view = product_view(code, store)
        price = view["cents_per_litre"] if limit_key == "cents_per_litre" else offer["cents"]
        if parsed["max_cents"] is None or (price is not None and price <= parsed["max_cents"]):
            results.append(view)
    results.sort(key=lambda item: (item["cents_per_litre"] is None,
                                  item["cents_per_litre"] if item["cents_per_litre"] is not None else item["offer"]["cents"]))
    return {**base, "status": "answered" if results else "no_match", "substitutes": results[:8],
            "eligible_count": len(results), "sources": [price_source(p) for p in results[:8]],
            "summary": f"{len(results)} results in the dated price snapshot."}
