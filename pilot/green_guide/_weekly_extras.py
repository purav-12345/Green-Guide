"""Bounded natural-language edits, shelf candidates and observed price watches."""
from datetime import date
from decimal import Decimal
import re

import zxingcpp

from ._ocr import open_image, read_lines
from ._weekly_models import artifact, rank_candidates
from .catalog import millilitres, normalize, products
from . import photo


def interpret(text, items, selected):
    if not isinstance(text, str) or not 1 <= len(text.strip()) <= 500:
        raise ValueError("Enter a shopping command of up to 500 characters.")
    plain = normalize(text)
    money = list(re.finditer(r"(?:€\s*(\d+(?:[,.]\d{1,2})?)|(\d+(?:[,.]\d{1,2})?)\s*(?:€|eur))", text, re.I))
    if re.search(r"\b(cheaper|optimize|optimiser|budget|moins cher)\b", plain):
        if len(money) != 1:
            return {"type": "clarify", "message": "What is the single basket budget in euros?"}
        amount = money[0][1] or money[0][2]
        cents = int(Decimal(amount.replace(",", ".")) * 100)
        if cents > 1000000:
            return {"type": "clarify", "message": "Choose a basket budget below €10,000."}
        return {"type": "request_plan", "plan_request": {"max_cents": cents, "goal": "lowest_cost"},
                "message": f"Preview a plan under €{cents / 100:.2f} with locked items preserved."}
    named = [item for item in items if item["code"] and item["code"] in plain.split()
             or normalize(item["name"]) and f' {normalize(item["name"])} ' in f' {plain} ']
    candidate = named[0] if len(named) == 1 else next(
        (item for item in items if item["id"] == selected), None) if not named else None
    if not candidate and not named and len(items) == 1:
        candidate = items[0]
    if not candidate:
        return {"type": "clarify", "message": "Select the item this command refers to."}
    if re.search(r"\b(keep|garde|garder|lock|verrouille)\b", plain):
        update = {"locked": True}
    elif re.search(r"\b(unlock|deverrouille)\b", plain):
        update = {"locked": False}
    else:
        mls = re.search(r"(?<![\d.,])(\d{1,5}(?:[.,]\d{1,3})?)\s*(ml|l|litres?)\b", text, re.I)
        packs = re.search(r"\b(\d{1,2}|one|two|three|un|deux|trois)\s+(packs?|bottles?|briques?|bouteilles?)\b", plain)
        if mls:
            volume = Decimal(mls[1].replace(",", ".")) * (1 if mls[2].lower() == "ml" else 1000)
            if volume != volume.to_integral_value():
                return {"type": "clarify", "message": "Use a whole number of millilitres."}
            update = {"ml": int(volume)}
        elif packs and candidate["code"] and (size := millilitres(products()[candidate["code"]])):
            numbers = {"one": 1, "two": 2, "three": 3, "un": 1, "deux": 2, "trois": 3}
            update = {"ml": (int(packs[1]) if packs[1].isdigit() else numbers[packs[1]]) * size}
        else:
            return {"type": "clarify", "message": "Try a quantity in mL, a pack count, or a request to lock the item."}
        if not 1 <= update["ml"] <= 50000:
            return {"type": "clarify", "message": "Use a quantity between 1 and 50,000 mL."}
    return {"type": "edit", "item_id": candidate["id"], "item": update, "message": f'Preview change to {candidate["name"]}.'}


def find_shelf(state, content):
    image = open_image(content)
    wanted = {row["code"] for row in state["items"] if row["code"]}
    substitutes = set()
    from .catalog import location
    for code in wanted:
        substitutes.update(item["code"] for item in rank_candidates(code, location(), state["preferences"]))
    decoded = zxingcpp.read_barcodes(image)
    matches = []
    for detection in decoded:
        if not photo.valid_gtin(detection.text):
            continue
        code = photo.gtin_index().get(detection.text.zfill(14))
        points = [detection.position.top_left, detection.position.top_right,
                  detection.position.bottom_right, detection.position.bottom_left]
        box = [min(p.x for p in points) / image.width, min(p.y for p in points) / image.height,
               max(p.x for p in points) / image.width, max(p.y for p in points) / image.height]
        status = "on_list" if code in wanted else "alternative" if code in substitutes else "other" if code else "unknown"
        matches.append({"code": code, "name": products()[code]["name"] if code else "Outside this catalog",
                        "box": box, "status": status, "method": "barcode", "requires_confirmation": True})
    if matches:
        return matches
    width, height = image.size
    regions = [(x * width // 2, y * height // 2, (x + 1) * width // 2, (y + 1) * height // 2)
               for y in range(2) for x in range(2)] if min(width, height) >= 100 else [(0, 0, width, height)]
    for box in regions:
        crop = image.crop(box)
        try:
            text = " ".join(row["text"] for row in read_lines(crop, 11))
        except ValueError:
            text = ""
        candidates = photo.ranked(text, photo.descriptor(crop))
        shortlist = [{"code": code, "name": products()[code]["name"], "score": round(score, 3)}
                     for score, code, _agreement, _similarity in candidates if code in wanted | substitutes]
        matches.append({"status": "review" if shortlist else "unknown", "method": "tiles",
                        "box": [box[0] / width, box[1] / height, box[2] / width, box[3] / height],
                        "candidates": shortlist, "requires_confirmation": True})
    return matches


def alerts(watches, as_of=None):
    snapshot = artifact("weekly_price_series.json")
    reference = date.fromisoformat(as_of or snapshot["window_end"])
    results = []
    for watch in watches:
        series = snapshot["series"].get(f'{watch["code"]}:{watch["location"]}', [])
        current = next((record for record in reversed(series) if record["date"] <= reference.isoformat()), None)
        if not current or (reference - date.fromisoformat(current["date"])).days > 30:
            continue
        size = millilitres(products()[watch["code"]])
        if size and current["cents"] * 1000 <= watch["target_cents_per_l"] * size:
            results.append({**watch, **current, "name": products()[watch["code"]]["name"],
                            "cents_per_l": round(current["cents"] * 1000 / size, 2),
                            "as_of": reference.isoformat(), "source": "historical observed offer"})
    return results
