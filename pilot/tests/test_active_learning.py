import unittest
from green_guide.active_learning import run
from green_guide.app import create_app


class ReviewTests(unittest.TestCase):
    def test_overlapping_tasks_do_not_double_count(self):
        tasks = [
            {"id": "one", "product_key": "a", "kind": "missing_variant", "minutes": 2, "blocked_decisions": ["a", "b"]},
            {"id": "duplicate", "product_key": "a", "kind": "duplicate_listing", "minutes": 2, "blocked_decisions": ["a", "b"]},
            {"id": "two", "product_key": "b", "kind": "missing_evidence", "minutes": 2, "blocked_decisions": ["c"]},
        ]
        result = run({"budget_minutes": 4, "tasks": tasks})
        self.assertEqual([task["id"] for task in result["selected"]], ["one", "two"])
        self.assertEqual(result["distinct_blocked_decisions_covered"], 3)

    def test_all_seven_features_are_visible(self):
        features = create_app().test_client().get("/api/features").json["features"]
        self.assertEqual({feature["id"] for feature in features},
                         {"substitutes", "evidence", "photo", "optimize", "genie", "receipt", "review"})
