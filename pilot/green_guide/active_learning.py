"""Allocate a review-time budget using marginal coverage of blocked decisions."""
from dataclasses import dataclass
import json

from .catalog import DATA, positive_int

FEATURE = {"id": "review", "title": "Prioritize catalog reviews",
           "description": "Choose the checks that can unblock the most shopping decisions within a review budget."}
KINDS = {"missing_variant", "conflicting_label", "missing_evidence", "duplicate_listing"}


@dataclass(frozen=True)
class Task:
    id: str
    kind: str
    product_key: str
    minutes: int
    decisions: frozenset[str]
    confidence: float


def example(_product):
    benchmark = json.loads((DATA / "review_replay.json").read_text())
    return {"budget_minutes": benchmark["budget_minutes"], "tasks": benchmark["tasks"][:12]}


def validated_task(raw):
    if not isinstance(raw, dict):
        raise ValueError("Each task must be an object.")
    key = raw.get("id")
    kind = raw.get("kind")
    product = raw.get("product_key")
    minutes = positive_int(raw.get("minutes"), "minutes", 120)
    decisions = raw.get("blocked_decisions")
    confidence = raw.get("fixability", 1.0)
    if (not isinstance(key, str) or not 1 <= len(key) <= 80 or not isinstance(kind, str) or kind not in KINDS
            or not isinstance(product, str) or not 1 <= len(product) <= 80
            or type(confidence) not in (int, float) or not 0 <= confidence <= 1):
        raise ValueError("Task ID, kind, product key or fixability is invalid.")
    if not isinstance(decisions, list) or not 1 <= len(decisions) <= 300 or not all(
            isinstance(d, str) and 1 <= len(d) <= 80 for d in decisions):
        raise ValueError("Provide one to 300 opaque decision IDs per task.")
    return Task(key, kind, product, minutes, frozenset(decisions), confidence)


def prioritize(tasks, budget, method="marginal"):
    remaining = list(tasks)
    covered = set()
    chosen = []
    while remaining:
        eligible = [(i, task) for i, task in enumerate(remaining) if task.minutes <= budget]
        if not eligible:
            break
        if method == "fifo":
            index, task = eligible[0]
        elif method == "demand":
            index, task = max(eligible, key=lambda row: (len(row[1].decisions), -row[1].minutes, -row[0]))
        else:
            index, task = max(eligible, key=lambda row: (
                len(row[1].decisions - covered) * row[1].confidence / row[1].minutes, -row[0]))
        marginal = task.decisions - covered
        remaining.pop(index)
        if method == "marginal" and (not marginal or not task.confidence):
            break
        covered |= marginal
        budget -= task.minutes
        chosen.append({"id": task.id, "kind": task.kind, "product_key": task.product_key, "minutes": task.minutes,
                       "new_decisions": len(marginal), "fixability": task.confidence})
    return {"selected": chosen, "distinct_blocked_decisions_covered": len(covered),
            "unused_minutes": budget}


def run(payload):
    budget = positive_int(payload.get("budget_minutes"), "budget_minutes", 480, allow_zero=True)
    raw = payload.get("tasks")
    if not isinstance(raw, list) or len(raw) > 200:
        raise ValueError("Supply a list of up to 200 review tasks.")
    tasks = [validated_task(item) for item in raw]
    if len({task.id for task in tasks}) != len(tasks):
        raise ValueError("Task IDs must be unique.")
    result = prioritize(tasks, budget)
    result["summary"] = f'{len(result["selected"])} reviews selected for the current budget.'
    return result
