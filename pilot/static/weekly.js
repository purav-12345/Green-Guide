const id = key => document.getElementById(key);
let state, active, catalog = [];
let inviteToken, shareToken;
const money = value => new Intl.NumberFormat("en-IE", {style:"currency", currency:"EUR"}).format(value / 100);
const byForm = event => Object.fromEntries(new FormData(event.currentTarget));
const post = (path, data) => api(path, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)});
const household = tail => `/households/${active}${tail || ""}`;
const textOf = (code, fallback) => catalog.find(p => p.code === code)?.name || fallback || code;

async function api(path, options) {
  const response = await fetch("/api/weekly" + path, options);
  const data = await response.json();
  if (!response.ok) throw Error(data.error || `Request failed (${response.status}).`);
  return data;
}
function run(action) {
  return async event => {
    event?.preventDefault();
    try { await action(event); } catch (error) { id("notice").textContent = error.message; }
  };
}
function label(text, tag = "p") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function button(text, action) {
  const node = label(text, "button");
  node.type = "button";
  node.addEventListener("click", run(action));
  return node;
}
function panel(text) {
  const node = label("", "article");
  node.className = "weekly-panel";
  node.append(label(text));
  return node;
}
function localLink(fragment) {
  return new URL("/weekly#" + fragment, window.location.origin).href;
}
function copy(text, target) {
  target.replaceChildren();
  const input = document.createElement("input");
  input.readOnly = true;
  input.value = text;
  input.setAttribute("aria-label", "Copy this value");
  target.append(input, button("Copy", () => navigator.clipboard.writeText(text)));
}
async function mutate(route, data) {
  const value = await post(household(route), {revision:state.revision, ...data});
  await loadState();
  return value;
}
function options(select, values) {
  select.replaceChildren(...values.map(([value, name]) => new Option(name, value)));
}
function loadHouseholds(rows, desired) {
  options(id("households"), rows.map((p, i) => [p.id, `List ${i + 1} · ${p.role}`]));
  active = rows.find(x => x.id === desired)?.id || rows[0]?.id;
  id("households").value = active;
  if (active) sessionStorage.setItem("green-guide-weekly-space", active);
}
async function loadState() {
  if (!active) return;
  state = await api(household());
  id("invite").disabled = state.role !== "owner";
  options(id("intent-item"), [["","Choose an item"], ...state.items.map(p => [p.id,p.name])]);
  id("items").replaceChildren(...state.items.map(item => {
    const held = state.pantry_suggestions.find(x => x.id === item.id);
    const itemPanel = panel(`${item.name} · ${item.ml} mL${item.locked ? " · locked" : ""}${item.code ? "" : " · choose barcode"}${held ? ` · ${held.at_home_ml} mL at home` : ""}`);
    const editor = document.createElement("form");
    editor.className = "weekly-row";
    const variant = document.createElement("input");
    variant.setAttribute("list", "weekly-catalog");
    variant.setAttribute("aria-label", "Catalog barcode for " + item.name);
    variant.placeholder = "Choose barcode";
    variant.value = item.code || "";
    const volume = document.createElement("input");
    volume.type = "number"; volume.min = "1"; volume.max = "50000"; volume.value = item.ml;
    volume.setAttribute("aria-label", "Quantity in millilitres for " + item.name);
    const save = label("Save item", "button");
    editor.append(variant, volume, save);
    editor.addEventListener("submit", run(() => mutate("/items", {type:"edit",item_id:item.id,item:{code:variant.value || null,ml:Number(volume.value)}})));
    itemPanel.append(editor,
      button(item.locked ? "Unlock" : "Lock", () => mutate("/items",{type:"edit",item_id:item.id,item:{locked:!item.locked}})),
      button("Remove", () => mutate("/items",{type:"remove",item_id:item.id})));
    if (item.code) {
      const mode = document.createElement("select");
      mode.setAttribute("aria-label", "Rank alternatives for " + item.name);
      options(mode,[["familiar","Familiar brand"],["budget","Lowest price per litre"],["pack","Similar pack size"]]);
      itemPanel.append(mode, button("Compare alternatives", async () => {
        const results = await post(household("/alternatives"), {code:item.code,mode:mode.value});
        const view = itemPanel.querySelector(".alternatives") || document.createElement("div");
        view.className = "alternatives";
        view.replaceChildren(...results.candidates.map(candidate => label(`${candidate.name} · ${money(candidate.offer.cents)} · proposal only`)));
        if (!results.candidates.length) view.append(label("No eligible alternatives in this snapshot."));
        itemPanel.append(view);
      }),
      button("Share public comparison", async () => copy(localLink("comparison=" + (await post("/shares",{code:item.code})).share), id("private-link"))));
    }
    return itemPanel;
  }));
  const prefs = id("preferences");
  options(id("required"), [["","Any documented label"], ...[...new Set(catalog.flatMap(p => p.labels))].sort().map(tag => [tag,tag])]);
  prefs.elements.required.value = state.preferences.required_labels[0] || "";
  prefs.elements.brand.value = state.preferences.brand;
  prefs.elements.excluded.value = state.preferences.excluded_codes.join(", ");
  for (const element of prefs.elements) element.disabled = state.role !== "owner";
  id("pantry-list").replaceChildren(...Object.entries(state.pantry).sort((a,b) => (a[1].expires || "9999").localeCompare(b[1].expires || "9999")).map(([code, item]) => {
    const now = new Date().toISOString().slice(0,10);
    const line = panel(`${item.name} · ${item.ml} mL${item.expires ? ` · ${item.expires < now ? "Past use-by date" : "Use by"} ${item.expires}` : ""}`);
    line.append(button("Running low (100 mL)", () => mutate("/pantry",{code,ml:100,expires:item.expires})),
                button("Remove from pantry", () => mutate("/pantry",{code,ml:0})));
    return line;
  }));
  id("proposal").replaceChildren();
  if (state.proposal) {
    const proposal = state.proposal;
    id("proposal").append(label(`Proposed basket · ${money(proposal.cost_cents)}`, "h3"));
    for (const line of proposal.lines) id("proposal").append(label(`${line.action.toUpperCase()} · ${line.name} · ${money(line.cents)}`));
    if (proposal.can_approve) for (const decision of ["accept","dismiss"]) id("proposal").append(
      button(decision === "accept" ? "Approve proposal" : "Dismiss proposal", async () => {
        await mutate("/approve",{decision}); await showHistory();
      }));
    else id("proposal").append(label("Waiting for another household member to approve."));
  }
  await showWatches();
}
async function showWatches() {
  const result = await api(household("/alerts"));
  id("watch-list").replaceChildren(...result.watches.map(item => {
    const hit = result.alerts.find(alert => alert.code === item.code);
    const line = panel(`${textOf(item.code)} · target ${money(item.target_cents_per_l)}/L${hit ? ` · ${money(hit.cents_per_l)}/L observed ${hit.date}` : " · No qualifying recent observation in this snapshot"}`);
    line.append(button("Remove watch", () => mutate("/alerts",{code:item.code,remove:true})));
    return line;
  }));
}
async function showHistory() {
  const {events, repeat_substitutes} = await api("/history");
  const bought = new Set(events.filter(event => event.kind === "bought" || event.kind === "undone").map(event => event.accepted_id));
  id("history").replaceChildren(...repeat_substitutes.map(item=>label(`Repeat substitute: ${item.name} · ${item.purchases} recorded shops`)), ...events.map(event => {
    const line = panel(`${event.kind} · ${new Date(event.at * 1000).toLocaleDateString()}${event.cost_cents == null ? "" : " · " + money(event.cost_cents)}`);
    for (const item of event.lines || []) {
      const rate = item.pack_ml && item.packs ? ` · ${money(item.cents * 1000 / (item.pack_ml * item.packs))}/L` : "";
      const entry = label(`${item.name}${rate} `);
      const source = new URL(item.source);
      if (source.protocol === "https:" && source.hostname === "world.openfoodfacts.org") {
        const link = label("Product evidence", "a");
        link.href = source.href;
        entry.append(link);
      }
      if (item.evidence?.category_factor) entry.append(document.createTextNode(` · category factor ${item.evidence.category_factor.climate_kg_co2e_per_kg} kg CO₂e/kg`));
      line.append(entry);
    }
    if (event.kind === "accepted" && !bought.has(event.id)) {
      if (event.lines.some(item=>item.action !== "skip")) line.append(button("Mark bought", async () => {
        await post(`/history/${event.id}/purchase`,{}); await showHistory();
      }));
      if (event.space === active) line.append(button("Undo approved plan", async () => {
        await post(`/history/${event.id}/undo`,{revision:state.revision}); await loadState(); await showHistory();
      }));
    }
    if (["accepted","bought"].includes(event.kind)) line.append(button("Reuse this shop", async () => {
      await post(`/history/${event.id}/reuse`,{space:active,revision:state.revision}); await loadState();
    }));
    return line;
  }));
}
const action = (key, type, callback) => id(key).addEventListener(type,run(callback));
action("households","change", async event => { active = event.target.value; sessionStorage.setItem("green-guide-weekly-space",active); await loadState(); });
action("refresh","click",loadState);
action("bulk-form","submit",async event => { const {lines} = byForm(event); await mutate("/items",{lines}); id("bulk").value = ""; });
action("catalog-form","submit",event => { const fields=byForm(event); return mutate("/items",{type:"add",item:{code:fields.code,ml:Number(fields.ml)}}); });
action("preferences","submit",event => { const fields=byForm(event); return mutate("/preferences",{required_labels:fields.required?[fields.required]:[],brand:fields.brand,excluded_codes:fields.excluded.split(",").map(x=>x.trim()).filter(Boolean)}); });
action("pantry","submit",event => { const fields=byForm(event); return mutate("/pantry",{...fields,ml:Number(fields.ml)}); });
action("plan","submit",async event => {
  const fields=byForm(event);
  const result=await mutate("/plan",{goal:fields.goal,max_cents:Math.round(Number(fields.budget)*100)});
  if (!result.lines) id("notice").textContent=result.summary;
});
action("watch","submit",event => { const fields=byForm(event); return mutate("/alerts",{code:fields.code,target_cents_per_l:Math.round(Number(fields.threshold)*100)}); });
action("invite","click",async () => copy(localLink("invite=" + (await post(household("/invite"),{})).invite),id("private-link")));
action("join","click",async () => { const joined=await post("/join",{invite:inviteToken}); loadHouseholds((await post("/start",{})).households,joined.id); id("join-section").hidden=true; history.replaceState(null,"","/weekly"); await loadState(); });
action("suggest","click",async () => {
  const {suggestions}=await api(household("/recommendations"));
  id("suggestions").replaceChildren(...suggestions.map(p => {
    const row=panel(`${p.name} · ${p.reason}`);
    if (!state.items.some(item=>item.code===p.code)) row.append(button("Add suggestion",()=>mutate("/items",{type:"add",item:{code:p.code}})));
    return row;
  }));
  if (!suggestions.length) id("suggestions").append(label("No repeat items to add. Pantry items stay off this list."));
});
action("intent","submit",async event => {
  const values=byForm(event);
  const parsed=await post(household("/intent"),{text:values.text,selected:values.item,revision:state.revision});
  id("intent-preview").replaceChildren(label(parsed.message));
  if(parsed.confirmation) id("intent-preview").append(button("Confirm interpreted action",async()=>{
    const outcome=await post(household("/intent/confirm"),{confirmation:parsed.confirmation});
    if(outcome.plan_request) {
      const result=await mutate("/plan",outcome.plan_request);
      if(!result.lines) id("notice").textContent=result.summary;
    } else await loadState();
    id("intent-preview").replaceChildren();
  }));
});
let shelfUrl;
action("shelf","submit",async event=>{
  const data = new FormData(event.currentTarget);
  const image = data.get("image");
  const result = await api(household("/shelf"),{method:"POST",body:data});
  if(shelfUrl) URL.revokeObjectURL(shelfUrl);
  shelfUrl=URL.createObjectURL(image);
  const imageElement=document.createElement("img");
  imageElement.src=shelfUrl;
  imageElement.alt="Uploaded shelf with numbered detected regions";
  const imageWrap=document.createElement("div");
  imageWrap.className="image-wrap";
  imageWrap.append(imageElement);
  id("shelf-results").replaceChildren(imageWrap);
  result.matches.forEach((match,index)=>{
    const item=panel(`${index+1} · ${match.status} · ${match.name || match.candidates?.map(x=>x.name).join(", ") || "No confident candidate"}`);
    const box=document.createElement("div");
    const [x,y,w,h]=match.box;
    box.className="shelf-box";
    Object.assign(box.style,{left:`${x*100}%`,top:`${y*100}%`,width:`${(w-x)*100}%`,height:`${(h-y)*100}%`});
    box.append(label(String(index+1),"span"));
    imageWrap.append(box);
    if(match.code || match.candidates?.length) item.append(button("Confirm pack seen",event=>{event.currentTarget.disabled=true;event.currentTarget.textContent="Seen on this screen";}));
    id("shelf-results").append(item);
  });
});
action("account","click",async()=>copy((await post("/account",{})).recovery_key,id("account-key")));
action("restore","submit",async event=>{const {key}=byForm(event);loadHouseholds((await post("/restore",{recovery_key:key})).households);await loadState();await showHistory();});
action("logout","click",async()=>{await post("/leave-session",{});sessionStorage.removeItem("green-guide-weekly-space");window.location.assign("/");});
run(async()=>{
  const params=new URLSearchParams(window.location.hash.slice(1));
  inviteToken=params.get("invite");
  shareToken=params.get("comparison");
  if(inviteToken) id("join-section").hidden=false;
  if(shareToken){
    try {
      const comparison=await api("/shares/"+encodeURIComponent(shareToken));
      id("shared").hidden=false;
      id("shared-results").append(label(comparison.original.name,"h3"));
      for(const item of comparison.substitutes) id("shared-results").append(label(`${item.name} · ${money(item.offer.cents)} · observed ${item.offer.date}`));
    } catch(error) { id("notice").textContent=error.message; }
  }
  catalog=(await api("/catalog")).products;
  id("weekly-catalog").replaceChildren(...catalog.map(p=>new Option(p.name,p.code)));
  loadHouseholds((await post("/start",{})).households,sessionStorage.getItem("green-guide-weekly-space"));
  await loadState();
  await showHistory();
})();
