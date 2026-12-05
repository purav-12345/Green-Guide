"""Build reproducible public price windows and evaluate forecasts without train/test leakage."""
from datetime import date
import json
from pathlib import Path
import statistics
import sys
import duckdb
from green_guide.catalog import DATA, dataset, millilitres, products
from green_guide._weekly_extras import alerts


def main(path):
    db = duckdb.connect()
    db.read_parquet(str(path)).create_view("prices")
    chosen = db.execute("""
      SELECT product_code, location_id, date::VARCHAR, round(price*100)::INTEGER AS cents, id
      FROM prices WHERE type='PRODUCT' AND location_osm_address_country_code='FR'
        AND currency='EUR' AND price>0 AND location_id IS NOT NULL AND duplicate_of IS NULL
        AND product_code IN (SELECT unnest(?)) AND date BETWEEN '2025-12-01' AND '2026-12-03'
      QUALIFY row_number() OVER(PARTITION BY product_code,location_id,date ORDER BY id DESC)=1
      ORDER BY product_code,location_id,date
    """, [list(products())]).fetchall()
    series = {}
    for code, loc, day, cents, oid in chosen:
        series.setdefault(f"{code}:{loc}", []).append({"date": day, "cents": cents, "offer_id": oid})
    (DATA / "weekly_price_series.json").write_text(json.dumps({
        "window_end": "2026-12-03", "source": dataset()["manifest"]["prices"], "series": series,
        "join": "Distinct dated price observations for the pilot catalog and French locations."},
        separators=(",", ":")) + "\n")
    chronological_cases = []
    errors = []
    intervals = 0
    changed = 0
    for key, rows in series.items():
        code, loc = key.split(":")
        size = millilitres(products()[code])
        if not size:
            continue
        for index in range(3, len(rows)):
            prior = [row["cents"] for row in rows[max(0, index-7):index]]
            current = rows[index]
            threshold = round(statistics.median(prior) * 1000 / size)
            prediction = bool(alerts([{"code": code, "location": int(loc), "target_cents_per_l": threshold}], current["date"]))
            actual = current["cents"] * 1000 <= threshold * size
            chronological_cases.append((prediction, actual))
            if len(prior) >= 5:
                changed += prior[-1] != current['cents']
                errors.append((abs(prior[-1] - current["cents"]), abs(statistics.median(prior) - current["cents"])))
                ordered = sorted(prior)
                intervals += ordered[0] <= current["cents"] <= ordered[-1]
    predicted = sum(a for a, _ in chronological_cases)
    correct = sum(a and b for a, b in chronological_cases)
    result = {"series": len(series), "observations": len(chosen), "alert_replay_points": len(chronological_cases),
              "alert_qualifying": predicted, "alert_replay_agreement": sum(a == b for a, b in chronological_cases),
              "alert_rule_precision": correct / predicted if predicted else None,
              "alert_scope": "Rule replay over observed same-day prices; no future-price, stock or notification claims.",
              "rolling_backtest_points": len(errors), "observed_price_changes_in_backtest": changed, "forecast_evaluation_only": True,
              "last_price_mae_cents": round(statistics.mean(x[0] for x in errors), 2) if errors else None,
              "past_window_median_mae_cents": round(statistics.mean(x[1] for x in errors), 2) if errors else None,
              "past_window_minmax_empirical_coverage": round(intervals / len(errors), 4) if errors else None}
    (DATA.parent / "reports/weekly_prices.json").write_text(json.dumps(result, indent=2) + "\n")
    print(result)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
