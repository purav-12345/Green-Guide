import unittest
from green_guide.app import create_app
from green_guide.optimizer import Choice, solve


class BasketTests(unittest.TestCase):
    def test_budget_and_unknown_impact(self):
        client = create_app().test_client()
        payload = {"lines": [{"code": "3229820792132", "millilitres": 1000}], "max_cents": 500}
        actual = client.post("/api/optimize", json=payload).json
        self.assertEqual(actual["status"], "optimal")
        self.assertLessEqual(actual["cost_cents"], 500)
        carbon = client.post("/api/optimize", json={**payload, "goal": "lower_estimated_carbon"}).json
        self.assertEqual(carbon["status"], "insufficient_evidence")

    def test_worst_case_carbon_choice(self):
        group = [[Choice("original", 1, 100, False, (0, 0)),
                  Choice("both", 1, 100, True, (-30, -20)),
                  Choice("uneven", 1, 100, True, (-100, 10))]]
        self.assertEqual(solve(group, 100, 1, "lower_estimated_carbon")[1][0].code, "both")
        self.assertEqual(solve(group, 90, 1, "lowest_cost")[0], "infeasible")
