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

## Evidence extraction

Install Tesseract with English language data to use image uploads. Text extraction and published category lookup work without it. The evidence tool accepts text, a product code, or a package/price-tag image. Every extracted field carries the original line and, for images, a normalized location box. Candidate prices without a printed currency are marked for review. Agribalyse records are mapped through the source food code and are explicitly labeled category estimates.

- [ADEME dataset](https://www.data.gouv.fr/datasets/agribalyse-synthese), [frozen factor subset](data/agribalyse_subset.json)
- [Public price-tag dataset](https://huggingface.co/datasets/openfoodfacts/price-tag-extraction), [benchmark records](data/price_tag_benchmark.json), [measured results](reports/evidence.json)
- Reproduce from `pilot/` using `PYTHONPATH=. python tools/bench_evidence.py`. The tool caches public benchmark images locally and stores only case IDs, labels and checksums in the repository.

## Photo identification

Upload a pack image or type an EAN/UPC. ZXing resolves valid known barcodes first. Otherwise the app builds a shortlist from OCR agreement and compact color/edge descriptors. Confirm a shortlist result against the actual pack. The reference gallery and case manifest use distinct public Open Food Facts uploads. The images are fetched only for the benchmark, with links and checksums in [photo_gallery.json](data/photo_gallery.json).

Run `PYTHONPATH=. python tools/bench_photo.py`. See [measured results](reports/photo.json). The sample is small and drawn from the bundled catalog. It measures shortlist retrieval on public uploads and uses generated images for the exact known and unknown barcode tests.

## Basket optimization

The optimizer uses OR-Tools CP-SAT with whole-pack quantities, an upfront price cap, locked lines and a limit on changes. Supported goals are `lowest_cost`, `fewest_changes` and `lower_estimated_carbon`. The last mode needs explicit density assumptions and comparable Agribalyse category factors on both sides. The app shows insufficient evidence when those requirements fail. This historical replay does not verify inventory.

Run `PYTHONPATH=. python tools/bench_optimizer.py`. It benchmarks simulated grocery demand over recorded public prices against a line-order greedy baseline and exhaustive enumeration on small baskets. See [basket cases](data/optimizer_cases.json) and [measured results](reports/optimizer.json).

## Green Genie

The public-data assistant accepts focused English and French questions about beverage search, historical prices and category evidence. It shows its parsed filters, asks focused clarification questions and cites structured records for each result. The parser and explanations are deterministic and require no hosted model credentials.

Run `PYTHONPATH=. python tools/bench_genie.py`. See [authored query cases](data/genie_cases.json) and [measured report](reports/genie.json). Citation checks in this report measure source-host validity.

## Receipt matching

The receipt tool accepts EUR receipt lines or an image processed with local OCR. It ranks candidate products from the planned basket using printed product codes, label similarity and observed prices, then enforces planned quantities with global assignment. Users can inspect and confirm matches on the screen. Uploaded content is processed in memory. The application does not store receipt images or issue purchase confirmations to external systems.

Run `PYTHONPATH=. python tools/bench_receipt.py`. The public CORD checksum manifest covers receipt-total OCR. Seeded abbreviated receipt lines exercise barcode suggestions against the frozen grocery catalog. This is an independent synthetic assignment check and not a test of live purchase conversion. See [benchmark cases](data/receipt_benchmark.json) and [measured results](reports/receipt.json).

## Catalog review prioritization

The review tool chooses cases using marginal distinct decisions covered per estimated reviewer minute. You can supply task kind, product key, opaque blocked-decision IDs and a fixability estimate. The replay benchmark masks variants and compares FIFO, frequency and marginal coverage on a 35-minute simulated budget. Its future counts use later public price observations as a demand proxy.

Run `PYTHONPATH=. python tools/bench_review.py`. See [replay data](data/review_replay.json) and [measured results](reports/review.json). The local reviewer label store supports retriable submissions and JSON Lines export. Record labels with `python tools/review_data.py record REVIEW_ID TASK_ID resolved` and export with `python tools/review_data.py export`. It is private by default under the ignored `benchmark-cache/` folder. Training and promotion can consume the exported labels as a later offline step.

[Read the consolidated interpretation and benchmark limits](reports/README.md).

## Weekly shopping workspace

Open [the weekly workspace](/weekly) from the pilot homepage. It saves guest lists, public comparison links, household invitations, pantry quantities and private purchase history in a separate SQLite database. The UI also supports repeat-item prediction, preference-aware alternatives, pantry-aware plans, bilingual list-edit previews, shelf-photo candidates and observed-price watches.

The first visit creates a guest session. A recovery key is an account credential. Generating a new key invalidates the previous key. An invitation is single-use and expires after 24 hours. Public comparison links expire after 30 days and contain catalog and dated offer information. A household with multiple members requires a second person to approve a proposal. Undo is available before the next household edit or a purchase is recorded. Purchase records are self-reported and display the original planned historical price per litre.

Set `GREEN_GUIDE_WEEKLY_DB` to an absolute SQLite path when choosing a persistent data location. The default is the ignored `pilot/instance/weekly.sqlite` path. Set `GREEN_GUIDE_SECURE_COOKIE=1` for deployments terminated by HTTPS proxies. The shelf matcher uses ZXing and falls back to OCR and visual shortlists that need a human confirmation. Tesseract is needed for that fallback. Price watches display historical matches in the workspace. The available price density is too low to publish price forecasts.

### Benchmarks

Run the following from `pilot` after installing the normal dependencies.

```sh
python -m unittest discover -s tests
PYTHONPATH=. python tests/test_weekly.py
```

For the optional browser scenario, install Playwright and Chromium and run `PYTHONPATH=. python tools/smoke_weekly.py`. Use `CHROMIUM_EXECUTABLE` when using a system Chromium on a nonstandard path.

To recreate the portable models and price sample, install DuckDB and scikit-learn in the development environment. Download the `orders.csv` and `order_products__prior.csv` files from the pinned [Instacart snapshot](https://huggingface.co/datasets/attik/Instacart-Market-Basket-Analysis/tree/ff7fd3515d570a606635dfc263cf65216af57713), and the pinned Open Prices Parquet named in [the source manifest](data/catalog.json). The model report includes both Instacart input hashes.

```sh
PYTHONPATH=. python tools/train_weekly.py /path/to/orders.csv /path/to/order_products__prior.csv
PYTHONPATH=. python tools/weekly_prices.py /path/to/prices.parquet
```

See the [weekly feature evaluation](reports/weekly.md) for datasets, baselines, observed metrics and limits.
