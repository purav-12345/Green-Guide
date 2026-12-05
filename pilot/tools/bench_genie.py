"""Evaluate structured intent and source references on authored public-snapshot tasks."""
import json
from urllib.parse import urlparse

from green_guide.catalog import DATA
from green_guide.genie import run


def benchmark():
    cases = json.loads((DATA / "genie_cases.json").read_text())
    outcomes = []
    sources_checked = source_failures = 0
    for case in cases:
        result = run(case)
        requested = {key: value for key, value in case.items() if key not in {"question", "status"}}
        matched = all(result["filters"][key] == value for key, value in requested.items())
        status_ok = case.get("status") is None or case["status"] == result["status"]
        for source in result["sources"]:
            urls = [source] if isinstance(source, str) else [source.get("product"), source.get("price")]
            for url in filter(None, urls):
                sources_checked += 1
                source_failures += urlparse(url).hostname not in {
                    "world.openfoodfacts.org", "prices.openfoodfacts.org", "data.ademe.fr"}
        outcomes.append({"question": case["question"], "expected": requested, "actual": result["filters"],
                         "status": result["status"], "constraints_exact": matched, "status_ok": status_ok})
    return {"tasks": len(outcomes), "constraints_exact": sum(row["constraints_exact"] for row in outcomes),
            "task_success": sum(row["constraints_exact"] and row["status_ok"] for row in outcomes),
            "citation_urls_checked_for_allowed_source_host": sources_checked,
            "citation_url_source_host_errors": source_failures,
            "scope": "Project-authored tasks on the public catalog. Citation host checks do not assess semantic entailment.",
            "cases": outcomes}


if __name__ == "__main__":
    print(json.dumps(benchmark(), ensure_ascii=False, indent=2))
