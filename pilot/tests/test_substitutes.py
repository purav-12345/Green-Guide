import unittest
from green_guide.app import create_app
from green_guide.substitutes import run


class SubstituteTests(unittest.TestCase):
    def test_normal_entry_points(self):
        client = create_app().test_client()
        with client.get("/") as response:
            self.assertEqual(response.status_code, 200)
        self.assertEqual(client.get("/api/catalog?q=3229820792132").json["products"][0]["code"], "3229820792132")
        result = client.post("/api/substitutes", json={"code": "3229820792132"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(set(x["code"] for x in result.json["substitutes"]), {"3229820799346", "3229820804217"})

    def test_constraints(self):
        self.assertEqual(run({"code": "3229820792132", "max_cents": 0})["substitutes"], [])
        with self.assertRaises(ValueError):
            run({"code": "3229820792132", "required_labels": "organic"})
