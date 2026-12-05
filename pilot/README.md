# Green Guide public-data pilot

Run from the repository root with Python 3.12.

```sh
cd pilot
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
flask --app 'green_guide.app:create_app()' run
```

Open the URL printed by Flask. The pilot also runs with `gunicorn 'green_guide.app:create_app()'`.
The historical French grocery snapshot is included. Price observations do not guarantee current price or stock.

## Substitutes

Use the product finder or submit a barcode to `POST /api/substitutes`. The API filters by beverage family, the selected store, optional documented label tags, pack volume and upfront price. It orders eligible products by price per litre and lexical relevance. The explicit `allow_other_families` option broadens the family criteria.

Run `python -m unittest discover -s tests` and `PYTHONPATH=. python tools/bench_substitutes.py` from this directory. The small reviewed scenario set checks policy behavior and provides a price-only comparator. It has no purchase outcomes.

## Data attribution

The catalog includes a scoped [Open Prices](https://openfoodfacts.github.io/open-prices/guides/data/) subset, licensed under ODbL 1.0, and [Open Food Facts](https://huggingface.co/datasets/openfoodfacts/product-database) data, licensed under ODbL with individual database contents under DbCL. The linked images have the upstream image terms. The exact export revision, checksum, location and dates are in [catalog.json](data/catalog.json). The enrichment fields are frozen in that checked-in file. To regenerate the price subset, install DuckDB, download the manifest's Parquet file and run `python tools/build_catalog.py /path/to/prices.parquet`. Use `--enrich 0` for an offline derivation from the pinned Parquet alone. The optional live catalog enrichment can change over time.
