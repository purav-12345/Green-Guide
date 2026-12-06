# Green Guide walkthrough narration

Read each paragraph at its chapter time. The published walkthrough has on-screen captions. These paragraphs are the script for adding a voice track.

## 0:00 · Start with a shopping decision

Green Guide makes it easier to compare groceries by price, find substitutes, and plan a weekly shop. You can start as a guest or use Clerk sign-in.

## 0:12 · Choose what matters

The optional questionnaire lets you choose shopping goals and product categories. You can skip it and start comparing products right away.

## 0:22 · Choose whether to share activity

Personalization is opt-in. When enabled, the app can use product views, basket selections, and favorites to recommend items. You can change that choice any time.

## 0:33 · Find products to explore

The recommendations worker uses collaborative filtering when there is enough shared shopping history. New shoppers get catalog picks based on their preferences.

## 0:43 · Browse the public-data catalog

The pilot contains 119 product variants and 167 historical French price observations. Search by name or barcode, or narrow the catalog by category and demo impact.

## 0:55 · Compare pack and unit prices

Open a product to see the original pack, the observed price per litre, and comparable alternatives. The app keeps the source attached to the offer.

## 1:06 · Walk through the five lifecycle stages

The climate view splits the simulated pack footprint into raw materials, manufacturing, transportation, use, and disposal. The stage values add up to the pack total.

## 1:17 · Switch to the water scenario

The water view uses the same five stages. These are illustrative product-level values. The app shows published category estimates separately when evidence is available.

## 1:28 · Build a basket under a budget

Add a product to My list, set a budget, and lock items you want to keep. The optimizer works with the dated offers available in the catalog.

## 1:40 · Review the optimizer’s plan

A Python worker uses OR-Tools to find a feasible plan under the basket constraints. The result explains what to keep or swap before you apply it.

## 1:52 · Prepare the retailer list

Once you apply a plan, the retailer list shows quantities and links to the observed offers. It is a handoff to the source, and purchases happen separately.

## 2:04 · Use a barcode or pack photo

The scan flow checks for an exact barcode first. When the pack can’t be identified exactly, text and visual matching can provide candidates for review.

## 2:15 · Verify an exact catalog match

The barcode sample resolves to a catalog record. The product name, pack size, code, and observed offer provide context before the shopper acts.

## 2:26 · Check the source behind extracted fields

The document workflow accepts a label or PDF and keeps evidence attached to extracted fields. Uncertain values remain review candidates.

## 2:35 · See personal activity and footprint scenarios

The personal dashboard shows comparison and basket activity for the last seven days. The planned basket’s climate, water, and eco-score values are simulated.

## 2:46 · Choose whether to join the leaderboard

Signed-in shoppers can opt into the demo leaderboard under a generated alias. It ranks modeled basket scores without sharing names or basket contents.

## 2:57 · Read the source material

The reading room organizes guides and reports on food waste, packaging, and climate. Each article links to its publisher.

## 3:06 · Share a household shopping list

The weekly workspace supports typed items, catalog variants, invitations, and approvals. You can suggest repeat items or share a product comparison.

## 3:16 · Plan around what you already have

Track an item’s pantry quantity and use-by date. The keep, swap, or skip planner considers pantry stock and the household’s documented requirements.

## 3:26 · Use the assistant, shelf check, and price watch

Preview conversational list edits in English or French, identify products from a shelf photo, or set a price threshold against observed prices.

## 3:36 · Revisit past purchases and swaps

Private history records what the household marked as bought and which swaps were undone. Clerk sign-in lets you continue a linked workspace on another device.

## 3:47 · Ask a catalog-grounded question

Green Genie extracts supported shopping constraints from a question and returns offers from the dated price snapshot with their sources.

## 3:56 · Review a receipt-to-basket match

Receipt matching proposes which receipt lines correspond to planned products. Shoppers can review each suggested match before confirming it.

## 4:05 · Prioritize catalog gaps

The review queue ranks corrections under a reviewer time budget. This helps focus attention on missing or duplicated records that affect more comparisons.

## 4:16 · Follow a request through the stack

Next.js calls Express. MongoDB stores basket revisions and durable jobs. The Python worker processes OCR, optimization, and recommendations, while Flask serves the household workspace.

## 4:27 · Inspect the system while it runs

The operations view reports catalog and worker status. Docker Compose runs the services together, and GitHub Actions checks the build and exercises the hosted configuration.

## 4:38 · Compare the benchmark results

Photo retrieval found a correct top-three match on twelve of seventeen images, versus eight with OCR alone. The basket optimizer matched exhaustive search on all sixty simulated cases.
