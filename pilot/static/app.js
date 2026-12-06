const byId = id => document.getElementById(id);
const form = byId("feature-form");
let active;
let featuresById = {};
const price = cents => new Intl.NumberFormat("en", {style:"currency", currency:"EUR"}).format(cents / 100);

function addProduct(target, product, allowUse) {
  const row = document.createElement("article");
  const name = document.createElement("strong");
  name.textContent = product.name;
  const details = document.createElement("p");
  details.textContent = [
    product.quantity, product.code,
    product.offer ? price(product.offer.cents) + " observed " + product.offer.date : "No price at this location",
    product.cents_per_litre ? price(product.cents_per_litre) + " per litre" : "",
  ].filter(Boolean).join(" · ");
  row.append(name, details);
  if (allowUse) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Use barcode";
    button.addEventListener("click", () => {
      select(featuresById.substitutes);
      byId("payload").value = JSON.stringify({...featuresById.substitutes.example, code: product.code}, null, 2);
      byId("payload").focus();
    });
    row.append(button);
  }
  target.append(row);
}

function select(feature) {
  active = feature;
  for (const button of byId("tools").children) {
    button.setAttribute("aria-pressed", String(button.dataset.feature === feature.id));
  }
  byId("description").textContent = feature.description;
  let request = feature.example;
  if (feature.id === "optimize" || feature.id === "receipt") {
    try {
      const saved = JSON.parse(localStorage.getItem("green-guide-basket") || "null");
      if (saved?.lines?.length && feature.id === "optimize") request = saved;
      if (saved?.lines?.length && feature.id === "receipt") {
        request = {...request, location: saved.location, planned: saved.lines.map(line => ({code: line.code, quantity: line.planned_packs || 1}))};
      }
    } catch {}
  }
  byId("payload").value = JSON.stringify(request, null, 2);
  byId("json-request").hidden = feature.id === "genie";
  byId("question-request").hidden = feature.id !== "genie";
  byId("question").value = feature.id === "genie" ? feature.example.question : "";
  byId("upload").hidden = !feature.upload;
  byId("image").value = "";
  byId("summary").replaceChildren();
  byId("result-box").hidden = true;
  byId("status").textContent = "";
  form.hidden = false;
}

async function loadCatalog(query = "") {
  const response = await fetch("/api/catalog?q=" + encodeURIComponent(query));
  if (!response.ok) throw new Error("Catalog could not be loaded.");
  const {products} = await response.json();
  byId("catalog").replaceChildren();
  for (const product of products.slice(0, 20)) addProduct(byId("catalog"), product, Boolean(active));
  if (!products.length) byId("catalog").textContent = "No matching products.";
}

byId("catalog-form").addEventListener("submit", event => {
  event.preventDefault();
  loadCatalog(byId("query").value).catch(error => { byId("catalog").textContent = error.message; });
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const selection = active;
  const image = selection.upload && byId("image").files[0];
  const options = {method: "POST"};
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  byId("status").textContent = "Working…";
  byId("summary").replaceChildren();
  byId("result-box").hidden = true;
  try {
    if (image) {
      options.body = new FormData();
      options.body.append("image", image);
      if (selection.upload_with_payload) options.body.append("payload", byId("payload").value);
    } else {
      options.headers = {"Content-Type": "application/json"};
      options.body = JSON.stringify(selection.id === "genie"
        ? {question: byId("question").value} : JSON.parse(byId("payload").value));
    }
    const response = await fetch("/api/" + selection.id, options);
    const data = await response.json();
    if (selection !== active) return;
    if (!response.ok) throw new Error(data.error || "Request failed.");
    byId("result").textContent = JSON.stringify(data, null, 2);
    byId("result-box").hidden = false;
    byId("result-box").open = !data.substitutes?.length;
    if (data.substitutes) {
      for (const product of data.substitutes) addProduct(byId("summary"), product, false);
      byId("status").textContent = data.summary || (data.eligible_count + " eligible alternatives in the historical snapshot.");
    } else {
      if (data.product) addProduct(byId("summary"), data.product, true);
      for (const product of data.products || []) addProduct(byId("summary"), product, false);
      if (selection.id === "receipt") {
        for (const row of data.rows || []) {
          const line = document.createElement("article");
          line.textContent = `${row.label} · ${price(row.line_cents)} · ${row.suggested?.name || "No match"}`;
          if (row.suggested) {
            const review = document.createElement("button");
            review.type = "button";
            review.textContent = "Confirm this match";
            review.addEventListener("click", () => {
              review.textContent = "Match confirmed on this screen";
              review.disabled = true;
            });
            line.append(document.createElement("br"), review);
          }
          byId("summary").append(line);
        }
      }
      for (const candidate of data.candidates || []) {
        if (candidate.product || candidate.code) addProduct(byId("summary"), candidate.product || candidate, true);
      }
      byId("status").textContent = data.summary || "Result ready.";
      if (selection.id === "optimize" && data.lines?.length) {
        const heading = document.createElement("p");
        heading.textContent = `Proposed basket: ${price(data.cost_cents)} · ${data.changes} changes`;
        byId("summary").append(heading);
        for (const line of data.lines) addProduct(byId("summary"), line.product, false);
        const save = document.createElement("button");
        save.type = "button";
        save.textContent = "Save proposal on this device";
        save.addEventListener("click", () => {
          const request = {
            lines: data.lines.map(line => ({code: line.product.code, millilitres: line.millilitres, planned_packs: line.packs})),
            goal: "lowest_cost", location: data.location, max_cents: data.cost_cents,
          };
          try {
            localStorage.setItem("green-guide-basket", JSON.stringify(request));
            byId("status").textContent = "Proposal saved on this device.";
          } catch {
            byId("status").textContent = "This browser could not save the proposal.";
          }
        });
        byId("summary").append(save);
      }
    }
  } catch (error) {
    byId("status").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

fetch("/api/features").then(response => response.json()).then(({features, dataset}) => {
  byId("snapshot").textContent = `France · Historical price observations · ${dataset.window.join(" to ")}`;
  featuresById = Object.fromEntries(features.map(feature => [feature.id, feature]));
  for (const feature of features) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.feature = feature.id;
    button.textContent = feature.title;
    button.addEventListener("click", () => select(feature));
    byId("tools").append(button);
  }
  select(features[0]);
  return loadCatalog();
}).catch(error => { byId("status").textContent = error.message; });
