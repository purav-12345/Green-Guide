"""Extract receipt rows and match them to a historical basket without persistent uploads."""
from difflib import SequenceMatcher
from decimal import Decimal, InvalidOperation
import re

from ortools.sat.python import cp_model

from ._ocr import open_image, read_lines
from .catalog import location, normalize, offers, positive_int, product_view, products

FEATURE = {"id": "receipt", "title": "Match a receipt",
           "description": "Enter receipt lines or upload a receipt. Review barcode and text matches before trusting a purchase.",
           "upload": True, "upload_with_payload": True}
TOTAL = re.compile(r"^\s*(?:(?:grand|net|amount|jumlah)\s+)?total\b(?!\s*(?:item|qty|tax|discount|barang))", re.I)
ENDING_EUR = re.compile(r"\s(?:€\s*)?(-?\d+[,.]\d{2})\s*€?\s*$")
QUANTITY = re.compile(r"^\s*(\d{1,2})\s*[x×]\s+", re.I)
BARCODE = re.compile(r"(?<!\d)(\d{8,14})(?!\d)")


def example(product):
    return {"lines": [f'1 x {product["name"]} 2,49'], "planned": [product["code"]]}


def receipt_total(lines, currency):
    for line in reversed(lines):
        normalized = line.strip()
        if not TOTAL.search(normalized):
            continue
        numbers = re.findall(r"\d+(?:[.,]\d+)*(?!\d)", normalized)
        if not numbers:
            continue
        value = numbers[-1]
        if currency == "IDR":
            return int(value.replace(",", "").replace(".", ""))
        try:
            return int(Decimal(value.replace(",", ".")) * 100)
        except InvalidOperation:
            continue
    return None


def parse_rows(lines):
    parsed = []
    for line in lines:
        if TOTAL.search(line) or re.match(r"^\s*(sous.total|sub.total|payment|tva|carte|cash|remise)", line, re.I):
            continue
        amount = ENDING_EUR.search(line)
        if not amount:
            continue
        name = line[:amount.start()].strip()
        qty = QUANTITY.match(name)
        count = int(qty[1]) if qty else 1
        description = name[qty.end():] if qty else name
        if description and count > 0 and float(amount[1].replace(",", ".")) >= 0:
            parsed.append({"label": description, "quantity": count,
                           "line_cents": int(Decimal(amount[1].replace(",", ".")) * 100)})
    return parsed


def score(row, item, store):
    code = item["code"]
    embedded = BARCODE.search(row["label"])
    if embedded:
        return 1000 if embedded[1].zfill(14) == code.zfill(14) else 0
    observed, title = normalize(row["label"]), normalize(item["name"])
    words = [word for word in observed.split() if len(word) >= 3]
    target_words = set(title.split()) | set(normalize(item["brand"]).split())
    prefix = sum(any(t.startswith(word) for t in target_words) for word in words) / max(1, len(words))
    similarity = SequenceMatcher(None, observed, title).ratio()
    offer = offers().get((code, store))
    expected = offer["cents"] * row["quantity"] if offer else 0
    price = max(0, 1 - abs(row["line_cents"] - expected) / expected) if expected else 0
    return round(1000 * (.50 * prefix + .40 * similarity + .10 * price))


def match(rows, plans, store):
    model = cp_model.CpModel()
    edges = []
    for i, row in enumerate(rows):
        options = sorted(
            ((score(row, products()[code], store), code) for code in plans), reverse=True)
        edges.append([(value, code, model.new_bool_var(f"x_{i}_{j}"))
                      for j, (value, code) in enumerate(options[:8]) if value >= 420])
        if edges[-1]:
            model.add_at_most_one(flag for _, _, flag in edges[-1])
    for code, limit in plans.items():
        model.add(sum(rows[i]["quantity"] * flag for i, edge in enumerate(edges)
                      for _, target, flag in edge if code == target) <= limit)
    model.maximize(sum((value - 419) * flag for edge in edges for value, _, flag in edge))
    solver = cp_model.CpSolver()
    solver.parameters.num_search_workers = 1
    solver.parameters.max_time_in_seconds = .5
    status = solver.solve(model)
    results = []
    for row, edge in zip(rows, edges):
        chosen = next(((value, code) for value, code, flag in edge if solver.value(flag)), None) \
            if status in {cp_model.OPTIMAL, cp_model.FEASIBLE} else None
        results.append({
            **row, "status": "review" if chosen else "unmatched",
            "suggested": product_view(chosen[1], store) if chosen else None,
            "evidence": "printed_barcode" if chosen and chosen[0] == 1000 else "receipt_label_and_price" if chosen else None,
            "alternatives": [{"code": code, "score": value / 1000} for value, code, _ in edge[:3]],
        })
    return results


def process(lines, payload):
    if not isinstance(lines, list) or len(lines) > 120 or not all(isinstance(line, str) and len(line) <= 240 for line in lines):
        raise ValueError("Use up to 120 receipt lines of up to 240 characters.")
    store = location(payload.get("location"))
    items = payload.get("planned", [])
    if not isinstance(items, list) or len(items) > 50:
        raise ValueError("Provide up to 50 planned catalog barcodes or code/quantity objects.")
    plans = {}
    for entry in items:
        code = entry.get("code") if isinstance(entry, dict) else entry
        quantity = entry.get("quantity", 1) if isinstance(entry, dict) else 1
        if not isinstance(code, str) or code not in products():
            raise ValueError("Every planned item must use a catalog code.")
        plans[code] = plans.get(code, 0) + positive_int(quantity, "planned quantity", 100)
    rows = parse_rows(lines)
    # With no plan, use the selected historical location as the candidate catalog.
    if not plans:
        plans = {code: 100 for code, loc in offers() if loc == store}
    results = match(rows, plans, store)
    return {"rows": results, "detected_total_cents": receipt_total(lines, "EUR"),
            "suggested_rows": sum(row["status"] == "review" for row in results),
            "summary": "Receipt suggestions require review. Uploads are processed in memory and are not saved by the API."}


def run(payload):
    return process(payload.get("lines"), payload)


def run_upload(data, payload):
    return process([line["text"] for line in read_lines(open_image(data))], payload)
