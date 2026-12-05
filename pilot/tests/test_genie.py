import unittest
from green_guide.app import create_app
from green_guide.genie import run


class GenieTests(unittest.TestCase):
    def test_grounded_prices_and_questions(self):
        client = create_app().test_client()
        result = client.post("/api/genie", json={"question": "Oat drinks under €4 per litre."}).json
        self.assertEqual(result["status"], "answered")
        self.assertTrue(result["sources"])
        self.assertTrue(all(row["cents_per_litre"] <= 400 for row in result["substitutes"]))
        self.assertEqual(run({"question": "Oat drink for €2 or €4"})["status"], "clarify")
        self.assertEqual(run({"question": "Carbon footprint of 3229820804217"})["status"], "insufficient_evidence")
