"""One connected shopping workflow for guests and invited households."""
from datetime import date
import hmac
import json
import os
import re
import time

from flask import Blueprint, current_app, jsonify, request
from werkzeug.exceptions import Conflict, Forbidden, NotFound, Unauthorized

from . import _weekly_store as store
from ._weekly_plan import pantry_for, plan
from .catalog import location, millilitres, normalize, positive_int, product_view, products
from .evidence import evidence_for
from .substitutes import run as substitutes
from ._weekly_models import predict_reorders, rank_candidates
from ._weekly_extras import alerts, find_shelf, interpret

weekly = Blueprint("weekly", __name__, url_prefix="/api/weekly")
DAY = 86400


@weekly.after_request
def protect(response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


def body():
    item = request.get_json(silent=True)
    if not isinstance(item, dict):
        raise ValueError("Supply a JSON object.")
    return item


def linked_account():
    secret = os.getenv("GREEN_GUIDE_WEEKLY_BRIDGE_SECRET")
    signed = request.headers.get("X-Green-Guide-Account", "")
    match = re.fullmatch(r"(clerk:[a-f0-9]{64})\.(\d{10})\.([a-f0-9]{64})", signed)
    if not secret or not match:
        return None
    account, expires, signature = match.groups()
    expected = hmac.digest(secret.encode(), f"{account}.{expires}".encode(), "sha256").hex()
    return account if int(expires) > time.time() and hmac.compare_digest(expected, signature) else None


def actor(connection):
    if account := linked_account():
        row = connection.execute("SELECT actor FROM accounts WHERE account=?", (account,)).fetchone()
        if not row:
            raise Unauthorized("Open your weekly workspace to connect your account.")
        return row["actor"]
    return store.identify(connection, request.cookies.get(store.COOKIE))


def cookie(payload, token):
    response = jsonify(payload)
    response.set_cookie(store.COOKIE, token, max_age=30 * DAY, httponly=True, samesite="Lax",
                        secure=current_app.config["WEEKLY_SECURE_COOKIE"] or request.is_secure)
    return response


def household_list(connection, member):
    return [dict(row) for row in connection.execute("SELECT space AS id,role FROM members WHERE actor=? ORDER BY rowid", (member,))]


def default_state():
    return {"items": [], "pantry": {}, "preferences": {"required_labels": [], "excluded_codes": [], "brand": ""},
            "proposal": None, "watches": []}


@weekly.post("/start")
def start():
    body()
    with store.db(True) as connection:
        if account := linked_account():
            linked = connection.execute("SELECT actor FROM accounts WHERE account=?", (account,)).fetchone()
            if linked:
                return {"households": household_list(connection, linked["actor"])}
            try:
                member = store.identify(connection, request.cookies.get(store.COOKIE))
                if connection.execute("SELECT 1 FROM accounts WHERE actor=?", (member,)).fetchone():
                    member = None
            except Unauthorized:
                member = None
            if not member:
                member, space = store.secret(), store.secret()
                connection.execute("INSERT INTO actors(id) VALUES (?)", (member,))
                connection.execute("INSERT INTO spaces VALUES (?,?,?)", (space, 0, json.dumps(default_state())))
                connection.execute("INSERT INTO members VALUES (?,?,'owner')", (space, member))
            connection.execute("INSERT INTO accounts VALUES (?,?)", (account, member))
            connection.execute("UPDATE actors SET recovery=NULL WHERE id=?", (member,))
            connection.execute("DELETE FROM sessions WHERE actor=?", (member,))
            response = jsonify({"households": household_list(connection, member)})
            response.delete_cookie(store.COOKIE)
            return response
        try:
            member = actor(connection)
            return {"households": household_list(connection, member)}
        except Unauthorized:
            member, space = store.secret(), store.secret()
            connection.execute("INSERT INTO actors(id) VALUES (?)", (member,))
            connection.execute("INSERT INTO spaces VALUES (?,?,?)", (space, 0, json.dumps(default_state())))
            connection.execute("INSERT INTO members VALUES (?,?,'owner')", (space, member))
            return cookie({"households": [{"id": space, "role": "owner"}]}, store.session(connection, member))


@weekly.post("/account")
def account():
    body()
    with store.db(True) as connection:
        member = actor(connection)
        key = store.secret()
        connection.execute("UPDATE actors SET recovery=? WHERE id=?", (store.digest(key), member))
        return {"recovery_key": key}


@weekly.post("/restore")
def restore():
    key = store.digest(body().get("recovery_key"))
    with store.db(True) as connection:
        user = connection.execute("SELECT id FROM actors WHERE recovery=?", (key,)).fetchone()
        if not user:
            raise Unauthorized("Invalid account recovery key.")
        return cookie({"households": household_list(connection, user["id"])}, store.session(connection, user["id"]))


@weekly.post("/leave-session")
def logout():
    body()
    with store.db(True) as connection:
        connection.execute("DELETE FROM sessions WHERE token=?", (store.digest(request.cookies.get(store.COOKIE)),))
    response = jsonify({"signed_out": True})
    response.delete_cookie(store.COOKIE)
    return response


@weekly.post("/households/<space>/invite")
def invite(space):
    body()
    with store.db(True) as connection:
        state = store.state_of(connection, actor(connection), space)
        store.require_owner(state)
        token = store.secret()
        connection.execute("INSERT INTO invites VALUES (?,?,?)", (store.digest(token), space, int(time.time()) + DAY))
        return {"invite": token, "expires_in_seconds": DAY}


@weekly.post("/join")
def join():
    token = store.digest(body().get("invite"))
    with store.db(True) as connection:
        member = actor(connection)
        row = connection.execute("DELETE FROM invites WHERE token=? AND expires>? RETURNING space",
                                 (token, int(time.time()))).fetchone()
        if not row:
            raise NotFound("Invitation is missing, expired or already used.")
        connection.execute("INSERT OR IGNORE INTO members VALUES (?,?,'member')", (row["space"], member))
        return {"id": row["space"]}


def item_data(row):
    if not isinstance(row, dict):
        raise ValueError("Supply a list item.")
    text = row.get("name", "")
    code = row.get("code")
    if code is not None and (not isinstance(code, str) or code not in products()):
        raise ValueError("Choose a catalog variant.")
    if not isinstance(text, str) or len(text) > 100:
        raise ValueError("Use a name of up to 100 characters.")
    if not code:
        equal = [key for key, product in products().items() if normalize(product["name"]) == normalize(text)]
        code = equal[0] if len(equal) == 1 else text.strip() if text.strip() in products() else None
    if not code and not text.strip():
        raise ValueError("Enter an item or select a product.")
    locked = row.get("locked", False)
    if type(locked) is not bool:
        raise ValueError("locked must be a boolean.")
    return {"name": products()[code]["name"] if code else text.strip(), "code": code,
            "ml": positive_int(row.get("ml", millilitres(products()[code]) or 1000 if code else 1000), "ml", 50000),
            "locked": locked}


def add_item(state, raw):
    row = item_data(raw)
    if len(state["items"]) >= 12:
        raise ValueError("A household list supports up to 12 items.")
    if row["code"] and any(x["code"] == row["code"] for x in state["items"]):
        raise ValueError("This variant is already in the list. Edit its quantity.")
    state["items"].append({"id": store.secret(), **row})


def find_item(state, key):
    match = next((item for item in state["items"] if item["id"] == key), None)
    if not match:
        raise NotFound("List item unavailable.")
    return match


def apply_action(state, action):
    kind = action["type"]
    if kind == "add":
        add_item(state, action["item"])
    elif kind == "edit":
        row = find_item(state, action["item_id"])
        update = item_data({**row, **action["item"]})
        if update["code"] and any(x["id"] != row["id"] and x["code"] == update["code"] for x in state["items"]):
            raise ValueError("This variant is already in the list.")
        row.update(update)
    elif kind == "remove":
        state["items"].remove(find_item(state, action["item_id"]))
    else:
        raise ValueError("Unsupported list action.")


def state_view(state, member, members):
    proposal = state["proposal"]
    if proposal:
        proposal = {key: item for key, item in proposal.items() if key != "author"}
        proposal["can_approve"] = members == 1 or state["proposal"]["author"] != member
    return {**state, "proposal": proposal, "members": members,
            "pantry_suggestions": [{"id": item["id"], "code": item["code"], "at_home_ml": pantry_for(state, item["code"]),
                                    "covered": pantry_for(state, item["code"]) >= item["ml"]}
                                   for item in state["items"] if item["code"] and pantry_for(state, item["code"])]}


@weekly.get("/households/<space>")
def get_space(space):
    with store.db() as connection:
        member = actor(connection)
        state = store.state_of(connection, member, space)
        count = connection.execute("SELECT count(*) FROM members WHERE space=?", (space,)).fetchone()[0]
        return state_view(state, member, count)


def changed(connection, state):
    state["proposal"] = None
    store.write_state(connection, state)
    return {"revision": state["revision"]}


@weekly.post("/households/<space>/items")
def items(space):
    payload = body()
    with store.db(True) as connection:
        state = store.state_of(connection, actor(connection), space)
        store.assert_revision(state, payload.get("revision"))
        if "lines" in payload:
            lines = payload["lines"]
            if not isinstance(lines, str) or not lines.strip() or len(lines) > 1200:
                raise ValueError("Enter a short shopping list, one product per line.")
            for text in lines.splitlines():
                if text.strip():
                    add_item(state, {"name": text})
        elif payload.get("type") in ("add", "edit", "remove"):
            apply_action(state, {"type": payload["type"], "item_id": payload.get("item_id"), "item": payload.get("item", {})})
        else:
            raise ValueError("Choose add, edit, remove, or a typed list.")
        return changed(connection, state)


@weekly.post("/households/<space>/preferences")
def preferences(space):
    payload = body()
    labels, excluded, brand = payload.get("required_labels", []), payload.get("excluded_codes", []), payload.get("brand", "")
    allowed = {label for product in products().values() for label in product["labels"]}
    if not isinstance(labels, list) or any(not isinstance(tag, str) or tag not in allowed for tag in labels):
        raise ValueError("Use catalog label tags for requirements.")
    if not isinstance(excluded, list) or any(not isinstance(code, str) or code not in products() for code in excluded):
        raise ValueError("Use known product codes for exclusions.")
    if not isinstance(brand, str) or len(brand) > 120:
        raise ValueError("Use a brand name up to 120 characters.")
    with store.db(True) as connection:
        state = store.state_of(connection, actor(connection), space)
        store.require_owner(state)
        store.assert_revision(state, payload.get("revision"))
        state["preferences"] = {"required_labels": sorted(set(labels)), "excluded_codes": sorted(set(excluded)), "brand": brand}
        return changed(connection, state)


@weekly.post("/households/<space>/pantry")
def pantry(space):
    payload = body()
    code, expires = payload.get("code"), payload.get("expires") or None
    if not isinstance(code, str) or code not in products():
        raise ValueError("Choose a catalog product.")
    if expires is not None and (not isinstance(expires, str) or date.fromisoformat(expires).isoformat() != expires):
        raise ValueError("Use YYYY-MM-DD for the date.")
    quantity = positive_int(payload.get("ml"), "pantry millilitres", 50000, allow_zero=True)
    with store.db(True) as connection:
        state = store.state_of(connection, actor(connection), space)
        store.assert_revision(state, payload.get("revision"))
        if quantity:
            state["pantry"][code] = {"name": products()[code]["name"], "ml": quantity, "expires": expires}
        else:
            state["pantry"].pop(code, None)
        changed(connection, state)
        return {"revision": state["revision"], "use_first": sorted(
            (info for info in state["pantry"].values() if info["expires"]), key=lambda info: info["expires"])}


@weekly.post("/households/<space>/plan")
def make_plan(space):
    payload = body()
    with store.db() as connection:
        member = actor(connection)
        state = store.state_of(connection, member, space)
        store.assert_revision(state, payload.get("revision"))
    outcome = plan(state, payload)
    outcome.pop("groups", None)
    if not outcome.get("lines"):
        return outcome
    with store.db(True) as connection:
        state = store.state_of(connection, member, space)
        store.assert_revision(state, payload["revision"])
        proposal = {**outcome, "id": store.secret(), "author": member}
        state["proposal"] = proposal
        store.write_state(connection, state)
        store.append(connection, member, "planned", {"cost_cents": outcome["cost_cents"], "lines": outcome["lines"]})
        return {"revision": state["revision"], **outcome}


@weekly.post("/households/<space>/approve")
def approve(space):
    payload = body()
    with store.db(True) as connection:
        member = actor(connection)
        state = store.state_of(connection, member, space)
        store.assert_revision(state, payload.get("revision"))
        proposal = state["proposal"]
        if not proposal:
            raise NotFound("The proposed plan is no longer pending.")
        assembly = connection.execute("SELECT count(*) FROM members WHERE space=?", (space,)).fetchone()[0]
        if assembly > 1 and proposal["author"] == member:
            raise Forbidden("Another household member must approve this plan.")
        response = payload.get("decision")
        if response not in ("accept", "dismiss"):
            raise ValueError("Choose accept or dismiss.")
        event = "accepted" if response == "accept" else "dismissed"
        history_data = {"space": space, "cost_cents": proposal["cost_cents"], "lines": proposal["lines"]}
        if response == "accept":
            history_data.update({"before": state["items"], "approved_revision": state["revision"] + 1})
        key = store.append(connection, member, event, history_data)
        if response == "accept":
            by_code = {}
            # Multiple original items can converge on one substitute. Fold them into one list line.
            for line in proposal["lines"]:
                if line["action"] == "skip":
                    continue
                lock = find_item(state, line["item_id"])["locked"]
                existing = by_code.get(line["code"])
                if existing:
                    existing["ml"] += line["ml"]
                    existing["locked"] |= lock
                else:
                    by_code[line["code"]] = {"id": line["item_id"], "code": line["code"], "name": line["name"],
                                               "ml": line["ml"], "locked": lock}
            if any(item["ml"] > 50000 for item in by_code.values()):
                raise ValueError("A merged list line exceeds 50,000 mL.")
            state["items"] = list(by_code.values())
        return {**changed(connection, state), "history_id": key}


@weekly.get("/history")
def history():
    with store.db() as connection:
        rows = store.events(connection, actor(connection))
        frequency = {}
        for event in rows:
            if event["kind"] == "bought":
                for line in event["lines"]:
                    if line["action"] == "swap":
                        frequency[line["code"]] = frequency.get(line["code"], 0) + 1
            event.pop("before", None)
            event.pop("approved_revision", None)
        return {"events": rows, "repeat_substitutes": [
            {"code": code, "name": products()[code]["name"], "purchases": count}
            for code, count in sorted(frequency.items(), key=lambda pair: (-pair[1], pair[0]))
        ]}


@weekly.post("/history/<event_id>/undo")
def undo(event_id):
    payload = body()
    with store.db(True) as connection:
        member = actor(connection)
        owned = connection.execute("SELECT data FROM history WHERE id=? AND actor=? AND kind='accepted'",
                                   (event_id, member)).fetchone()
        if not owned:
            raise NotFound("Accepted plan unavailable.")
        record = json.loads(owned["data"])
        state = store.state_of(connection, member, record["space"])
        store.assert_revision(state, payload.get("revision"))
        if state["revision"] != record.get("approved_revision") or connection.execute(
                "SELECT 1 FROM history WHERE id=?", (f"purchase-{event_id}",)).fetchone():
            raise Conflict("The list changed or the plan was marked bought. Edit the current list instead.")
        state["items"] = record["before"]
        connection.execute("INSERT INTO history VALUES (?,?,?,?,?)",
                           (f"undo-{event_id}", member, "undone", int(time.time()),
                            json.dumps({"accepted_id": event_id, "lines": record["lines"]})))
        return changed(connection, state)


@weekly.post("/history/<event_id>/purchase")
def purchase(event_id):
    body()
    with store.db(True) as connection:
        member = actor(connection)
        row = connection.execute("SELECT data FROM history WHERE id=? AND actor=? AND kind='accepted'", (event_id, member)).fetchone()
        if not row:
            raise NotFound("Accepted plan unavailable.")
        # Derived ID and uniqueness make retrying the same purchase idempotent.
        marker = f"purchase-{event_id}"
        data = json.loads(row["data"])
        lines = [line for line in data["lines"] if line["action"] != "skip"]
        if not lines:
            raise ValueError("This plan has no items to mark bought.")
        if connection.execute("SELECT 1 FROM history WHERE id=?", (f"undo-{event_id}",)).fetchone():
            raise Conflict("This plan was undone.")
        result = {"accepted_id": event_id, "codes": sorted({line["code"] for line in lines}),
                  "lines": lines, "price_basis": "planned historical price; purchase self-reported"}
        connection.execute("INSERT OR IGNORE INTO history VALUES (?,?,?,?,?)",
                           (marker, member, "bought", int(time.time()), json.dumps(result)))
        return {"recorded": True, "id": marker}


@weekly.post("/history/<event_id>/reuse")
def reuse(event_id):
    payload = body()
    with store.db(True) as connection:
        member = actor(connection)
        owned = connection.execute("SELECT data FROM history WHERE id=? AND actor=? AND kind IN ('accepted','bought')",
                                   (event_id, member)).fetchone()
        if not owned or not isinstance(payload.get("space"), str):
            raise NotFound("Reusable plan unavailable.")
        state = store.state_of(connection, member, payload["space"])
        store.assert_revision(state, payload.get("revision"))
        current = {item["code"] for item in state["items"]}
        for line in json.loads(owned["data"])["lines"]:
            if line["action"] != "skip" and line["code"] not in current:
                add_item(state, {"code": line["code"], "ml": line["ml"]})
                current.add(line["code"])
        return changed(connection, state)


@weekly.post("/shares")
def share():
    payload = body()
    with store.db(True) as connection:
        actor(connection)
        # Rebuild from public fields; list names, constraints, budget and actor IDs never enter the snapshot.
        code = str(payload.get("code", ""))
        result = substitutes({"code": code, "location": payload.get("location")})
        key = store.secret()
        snapshot = {"original": result["original"], "substitutes": result["substitutes"][:3],
                    "price_basis": "historical public price observations"}
        connection.execute("INSERT INTO shares VALUES (?,?,?)", (store.digest(key), json.dumps(snapshot), int(time.time()) + 30 * DAY))
        return {"share": key}


@weekly.get("/shares/<token>")
def shared(token):
    with store.db() as connection:
        row = connection.execute("SELECT snapshot FROM shares WHERE token=? AND expires>?",
                                 (store.digest(token), int(time.time()))).fetchone()
        if not row:
            raise NotFound("Comparison unavailable.")
        return json.loads(row["snapshot"])


@weekly.get("/households/<space>/recommendations")
def recommend(space):
    with store.db() as connection:
        member = actor(connection)
        state = store.state_of(connection, member, space)
        histories = [entry["codes"] for entry in reversed(store.events(connection, member)) if entry["kind"] == "bought"]
        suggestions = [prediction for prediction in predict_reorders(histories)
                       if not pantry_for(state, prediction["code"])]
        return {"suggestions": suggestions, "prior_purchases": len(histories), "source": "personal" if histories else "public staples"}


@weekly.post("/households/<space>/alternatives")
def alternatives(space):
    payload = body()
    code = str(payload.get("code", ""))
    with store.db() as connection:
        state = store.state_of(connection, actor(connection), space)
    return {"candidates": rank_candidates(code, location(payload.get("location")), state["preferences"], payload.get("mode", "familiar"))}


@weekly.post("/households/<space>/intent")
def intent(space):
    payload = body()
    with store.db(True) as connection:
        member = actor(connection)
        state = store.state_of(connection, member, space)
        store.assert_revision(state, payload.get("revision"))
        action = interpret(payload.get("text"), state["items"], payload.get("selected"))
        if action["type"] == "clarify":
            return action
        key = store.secret()
        connection.execute("INSERT INTO intents VALUES (?,?,?,?,?,?)",
                           (store.digest(key), member, space, state["revision"], json.dumps(action), int(time.time()) + 900))
        return {**action, "confirmation": key}


@weekly.post("/households/<space>/intent/confirm")
def confirm(space):
    payload = body()
    with store.db(True) as connection:
        member = actor(connection)
        state = store.state_of(connection, member, space)
        record = connection.execute("""DELETE FROM intents WHERE token=? AND actor=? AND space=? AND expires>?
                                    RETURNING revision,action""",
                                    (store.digest(payload.get("confirmation")), member, space, int(time.time()))).fetchone()
        if not record:
            raise NotFound("Confirmation unavailable.")
        store.assert_revision(state, record["revision"])
        action = json.loads(record["action"])
        if action["type"] == "request_plan":
            return {"revision": state["revision"], "plan_request": action["plan_request"]}
        apply_action(state, action)
        return changed(connection, state)


@weekly.post("/households/<space>/shelf")
def shelf(space):
    with store.db() as connection:
        state = store.state_of(connection, actor(connection), space)
    if "image" not in request.files:
        raise ValueError("Upload a shelf photo.")
    return {"matches": find_shelf(state, request.files["image"].read())}


@weekly.route("/households/<space>/alerts", methods=["GET", "POST"])
def watch(space):
    with store.db(request.method == "POST") as connection:
        state = store.state_of(connection, actor(connection), space)
        if request.method == "POST":
            payload = body()
            store.assert_revision(state, payload.get("revision"))
            code = payload.get("code")
            if not isinstance(code, str) or code not in products():
                raise ValueError("Choose a catalog product.")
            state["watches"] = [item for item in state["watches"] if item["code"] != code]
            if not payload.get("remove"):
                if len(state["watches"]) >= 30:
                    raise ValueError("A household supports up to 30 watch items.")
                state["watches"].append({"code": code, "location": location(payload.get("location")),
                                         "target_cents_per_l": positive_int(payload.get("target_cents_per_l"), "target", 100000)})
            changed(connection, state)
        return {"revision": state["revision"], "watches": state["watches"], "alerts": alerts(state["watches"])}


@weekly.get("/catalog")
def catalog():
    return {"products": [{"code": code, "name": item["name"], "ml": millilitres(item), "labels": item["labels"]}
                         for code, item in products().items()]}
