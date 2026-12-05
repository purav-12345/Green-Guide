"""Build the redistributable subset from Open Prices and Open Food Facts."""
import argparse
import hashlib
import json
from pathlib import Path
import time
import urllib.error
import urllib.parse
import urllib.request

import duckdb

REVISION = "c86c98b30d03a647ad46d58e0a4f2199913118a9"
CHECKSUM = "5fd2b1a9cc906b0aa618843f4eda16f288ba35b04bb08e0f9cc0bf243cd23bc1"
PRICE_URL = f"https://huggingface.co/datasets/openfoodfacts/open-prices/resolve/{REVISION}/prices.parquet"
PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product/"
FIELDS = "code,product_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags,labels_tags,allergens_tags,ingredients_text,image_front_url,images,ecoscore_grade,ecoscore_data,packagings,last_modified_t"


def snapshot(parquet):
    db = duckdb.connect()
    db.read_parquet(str(parquet)).create_view("raw")
    db.execute("""
        CREATE TEMP VIEW eligible AS
        SELECT * FROM raw WHERE location_osm_address_country_code='FR'
        AND date BETWEEN DATE '2026-09-01' AND DATE '2026-12-03'
        AND currency='EUR' AND price>0 AND duplicate_of IS NULL AND type='PRODUCT'
        AND location_id IS NOT NULL AND product_code IS NOT NULL AND product_code <> ''
        AND list_contains(product_categories_tags, 'en:plant-based-beverages')
    """)
    location, label = db.execute("""
        SELECT location_id, any_value(location_osm_name)
        FROM eligible GROUP BY location_id ORDER BY count(DISTINCT product_code) DESC, location_id LIMIT 1
    """).fetchone()
    rows = db.execute("""
        SELECT id, product_code, CAST(round(price*100) AS INTEGER), date::VARCHAR, location_id
        FROM eligible WHERE location_id=? OR list_contains(product_categories_tags, 'en:oat-based-drinks')
        QUALIFY row_number() OVER (PARTITION BY location_id,product_code ORDER BY date DESC,id DESC)=1
        ORDER BY product_code, location_id
    """, [location]).fetchall()
    result = db.execute("""
        SELECT product_code, product_product_name, product_brands,
               product_quantity, product_product_quantity, product_product_quantity_unit,
               product_categories_tags, product_labels_tags, product_image_url, product_ecoscore_grade
        FROM eligible WHERE product_code IN (SELECT unnest(?))
        QUALIFY row_number() OVER (PARTITION BY product_code ORDER BY
            (product_product_name IS NOT NULL) DESC, date DESC, id DESC)=1
        ORDER BY product_code
    """, [sorted({r[1] for r in rows})]).fetchall()
    products = [{
        "code": code, "name": name or "", "brand": brands or "", "quantity": quantity or "",
        "amount": amount, "unit": unit, "categories": categories or [], "labels": labels or [],
        "allergens": [], "ingredients": "", "image": image, "raw_image_ids": [], "grade": grade,
        "food_code": None, "packagings": [], "modified": None,
        "source": f"https://world.openfoodfacts.org/product/{code}", "source_kind": "open_prices_catalog_snapshot",
    } for code, name, brands, quantity, amount, unit, categories, labels, image, grade in result]
    return location, label, rows, products


def product(code):
    url = PRODUCT_URL + urllib.parse.quote(code) + "?" + urllib.parse.urlencode({"fields": FIELDS})
    req = urllib.request.Request(url, headers={"User-Agent": "GreenGuide-public-data-pilot/1.0 (github.com/purav-12345/Green-Guide)"})
    with urllib.request.urlopen(req, timeout=15) as response:
        row = json.load(response).get("product")
    if not row:
        return None
    agribalyse = (row.get("ecoscore_data") or {}).get("agribalyse") or {}
    return {
        "code": code, "name": row.get("product_name") or "", "brand": row.get("brands") or "",
        "quantity": row.get("quantity") or "", "amount": row.get("product_quantity"),
        "unit": row.get("product_quantity_unit"), "categories": row.get("categories_tags") or [],
        "labels": row.get("labels_tags") or [], "allergens": row.get("allergens_tags") or [],
        "ingredients": row.get("ingredients_text") or "", "image": row.get("image_front_url"),
        "raw_image_ids": sorted(int(i) for i in (row.get("images") or {}) if i.isdigit()),
        "grade": row.get("ecoscore_grade"), "food_code": agribalyse.get("agribalyse_food_code"),
        "packagings": row.get("packagings") or [], "modified": row.get("last_modified_t"),
        "source": f"https://world.openfoodfacts.org/product/{code}", "source_kind": "open_food_facts_api",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parquet", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "data/catalog.json")
    parser.add_argument("--enrich", type=int, default=12, help="Maximum paced product API requests")
    args = parser.parse_args()
    with args.parquet.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != CHECKSUM:
            raise SystemExit("Unexpected Open Prices snapshot checksum")
    location, name, rows, products = snapshot(args.parquet)
    latest = {code: max(r[3] for r in rows if r[1] == code) for code in {r[1] for r in rows}}
    local_codes = {r[1] for r in rows if r[4] == location}
    priority = sorted(products, key=lambda p: (p["code"] in local_codes, "en:oat-based-drinks" in p["categories"], latest[p["code"]]), reverse=True)
    for old in priority[:args.enrich]:
        try:
            enriched = product(old["code"])
        except urllib.error.HTTPError as error:
            if error.code == 429:
                print("Product API is throttled. Retaining the remaining pinned export fields.")
                break
            if error.code != 404:
                raise
            enriched = None
        if enriched and enriched["name"]:
            old.update(enriched)
        time.sleep(0.75)
    products = [p for p in products if p["name"]]
    codes = {p["code"] for p in products}
    offers = [
        {"id": i, "code": code, "cents": cents, "date": date, "location": loc, "currency": "EUR"}
        for i, code, cents, date, loc in rows if code in codes
    ]
    result = {
        "manifest": {
            "prices": PRICE_URL, "prices_sha256": CHECKSUM,
            "catalog": "https://huggingface.co/datasets/openfoodfacts/product-database",
            "catalog_license": "ODbL 1.0 / DbCL; product images CC BY-SA per provider",
            "prices_license": "ODbL 1.0", "country": "FR", "window": ["2026-09-01", "2026-12-03"],
            "default_location": location, "location_name": name,
        },
        "products": products, "offers": offers,
    }
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(f"{len(products)} products, {len(offers)} price observations")


if __name__ == "__main__":
    main()
