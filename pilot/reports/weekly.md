# Weekly shopping workspace evaluation

| Feature | Measured result | Interpretation |
|---|---|---|
| Guest lists and public comparisons | Two typed lines created, one public comparison rendered, zero private fields leaked in the tested payload, and account restored in a second browser. | A functional scenario. First-comparison completion and shared-link returns need real traffic. |
| Household collaboration | One cross-member approval succeeded. A self-approval, stale edit, replayed invitation and two role/membership boundary attempts were rejected. | Measures authorization and conflict handling on the tested workflow. Shopper-level approval and undo rates need usage. |
| Pantry and use first | One dated pantry entry covered an exact list item and avoided a modeled duplicate 1,000 mL purchase. Eight covered items were skipped across 18 replay scenarios. | Historical or counterfactual result under explicit pantry quantities. The pilot does not measure household food waste. |
| Private price and swap history | Two purchase-record attempts produced one record. The tested unauthorized purchase failed. One undo succeeded and a subsequent purchase on the undone plan was rejected. | Purchase marks are user-reported. Price-per-litre entries reflect the original observed offer. |
| Next basket | **51.97% Recall@10** and **32.41% precision among returned items** for gradient boosting on 193 eligible held-out households. Recall was **50.75%** for frequency and **33.79%** for repeat-last. Candidate Brier score **0.0755** across 202 held-out households. | The model was trained on 798 different households from the public Instacart snapshot. Metrics apply to returning items in held-out last orders. Product identifiers are not mapped to Green Guide GTINs in that external dataset. |
| Contextual alternatives | Candidate recall at 20 was **100%** across six reviewed queries. Both the weakly supervised model and the price baseline hit an acceptable top-three choice in **6/6**. | Thirty weakly labeled training pairs, with oat and soy held out. Demonstrates the pipeline and configurable price, familiar-brand and pack-size views. This small benchmark shows no measured ranking uplift. |
| Keep, swap, or skip | **13/18 feasible historical plans**, **18/18 agreement with exhaustive enumeration**, and zero budget or lock violations. Eight covered lines were skipped. The combined plan cost changed by **−€8.75** across the 10 cases feasible with and without pantry. | Simulated budgets and pantry quantities with dated catalog offers. The JSON report contains p95 local planner time. |
| Conversational edits | **12/12** authored actions and arguments correct, including **four expected clarifications**. One verified edit required a revision-bound confirmation, with cross-user use and repeat confirmation rejected. | Local English/French parser on targeted commands. No hosted LLM benchmark was conducted. |
| Shelf check | **3/3** printed barcodes located on one generated multi-pack image. The one unknown code remained unknown, and the one exact list item was recognized. | Small synthetic test for barcode routing. Unreadable codes use tiled OCR and visual shortlist fallback. Field shelf detection mAP and gallery recall remain unmeasured for this feature. |
| Price watches | **46/46** observed-price replay decisions matched the rule definition. Of these, **45** met the price threshold. The forecast comparison had **29** rolling points and only **two** price changes. | Replayed historical observations, not predictions or notification delivery. The app serves observed matches and leaves forecasting offline. |

## Reproduce or inspect

- [Functional scenarios and individual plan and intent results](weekly_workflow.json)
- [Instacart input fingerprints and ranking results](weekly_models.json)
- [Public price coverage and replay results](weekly_prices.json)
- [Headless mobile browser checks](weekly_browser.json)

The runtime includes public-derived [dated offers](../data/weekly_price_series.json) and both portable model artifacts. The original public downloads remain in the local benchmark cache. All model and scenario results are offline or controlled verification and should be presented with their denominators.
