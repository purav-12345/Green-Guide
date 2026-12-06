"""Keep published ADEME category rows referenced by the bundled product snapshot."""
import argparse
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://data.ademe.fr/data-fair/api/v1/datasets/agribalyse-31-synthese/raw"


def build(path):
    catalog = json.loads((ROOT / "data/catalog.json").read_text())
    keys = {str(item["food_code"]) for item in catalog["products"] if item.get("food_code")}
    records = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            code = row["Code CIQUAL"]
            if code not in keys or row["Approche emballage "].lower() not in ("", "standard", "pack proxy"):
                continue
            records.setdefault(code, {"food_code": code, "name": row["Nom du Produit en Français"],
                                      "climate_kg_co2e_per_kg": float(row["Changement climatique"].replace(",", ".")),
                                      "packaging_basis": row["Approche emballage "], "source": SOURCE})
    return {"records": records, "source": SOURCE, "license": "Licence Ouverte 2.0 (Etalab)",
            "upstream_sha256": hashlib.sha256(path.read_bytes()).hexdigest()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    args = parser.parse_args()
    (ROOT / "data/agribalyse_subset.json").write_text(json.dumps(build(args.csv), ensure_ascii=False, indent=2) + "\n")
