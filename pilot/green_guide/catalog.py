"""Versioned public product and observed-price records."""
from functools import lru_cache
import json
from pathlib import Path
import re
import unicodedata

DATA = Path(__file__).resolve().parents[1] / "data"
FAMILIES = {
    "en:oat-based-drinks": "oat",
    "en:soy-based-drinks": "soy",
    "en:almond-based-drinks": "almond",
    "en:rice-based-drinks": "rice",
    "en:coconut-based-drinks": "coconut",
    "en:pea-based-drinks": "pea",
}


def normalize(text):
    plain = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode()
    return " ".join(re.findall(r"[a-z0-9]+", plain.lower()))


@lru_cache(maxsize=1)
def dataset():
    return json.loads((DATA / "catalog.json").read_text())


@lru_cache(maxsize=1)
def products():
    return {item["code"]: item for item in dataset()["products"]}


@lru_cache(maxsize=1)
def offers():
    return {(item["code"], item["location"]): item for item in dataset()["offers"]}


def location(value=None):
    if value in (None, ""):
        return dataset()["manifest"]["default_location"]
    if isinstance(value, bool) or not str(value).isdigit():
        raise ValueError("Use a numeric location from the price snapshot.")
    result = int(value)
    if result not in {key[1] for key in offers()}:
        raise ValueError("That location is absent from the price snapshot.")
    return result


def family(product):
    categories = set(product.get("categories", []))
    return next((name for tag, name in FAMILIES.items() if tag in categories), None)


def millilitres(product):
    quantity = str(product.get("quantity") or "").lower()
    match = re.fullmatch(r"\s*(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(ml|cl|l)\s*(?:e|℮)?\s*", quantity)
    if match:
        packs, number, unit = match.groups()
        amount = int(packs or 1) * float(number.replace(",", ".")) * {"ml": 1, "cl": 10, "l": 1000}[unit]
        return round(amount) if amount > 0 else None
    if quantity and re.search(r"[x×]", quantity):
        return None
    unit = normalize(product.get("unit") or "")
    try:
        amount = float(product.get("amount"))
    except (ValueError, TypeError):
        return None
    multiplier = {"ml": 1, "cl": 10, "l": 1000}.get(unit)
    return round(amount * multiplier) if multiplier and 0 < amount < 100000 else None


def positive_int(value, name, maximum, allow_zero=False):
    if type(value) is not int or not int(not allow_zero) <= value <= maximum:
        raise ValueError(f"{name} must be an integer from {int(not allow_zero)} to {maximum}.")
    return value


def product_view(code, store):
    item = products()[code]
    offer = offers().get((code, store))
    amount = millilitres(item)
    return {
        "code": code, "name": item["name"], "brand": item["brand"], "quantity": item["quantity"],
        "millilitres": amount, "family": family(item), "labels": item["labels"],
        "offer": offer, "cents_per_litre": round(offer["cents"] * 1000 / amount, 2) if offer and amount else None,
        "source": item["source"],
    }
