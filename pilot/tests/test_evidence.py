import unittest
from green_guide.app import create_app


class EvidenceTests(unittest.TestCase):
    def test_source_quote_and_category_scope(self):
        client = create_app().test_client()
        result = client.post("/api/evidence", json={"code": "3229820792132", "text": "1 L\nPrix 2,29 €"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json["claims"][1]["value"], 229)
        self.assertEqual(result.json["claims"][1]["source"]["quote"], "Prix 2,29 €")
        self.assertEqual(result.json["product_evidence"]["category_factor"]["food_code"], "18905")
        self.assertIn("category", result.json["product_evidence"]["scope"])

    def test_bad_upload_is_a_client_error(self):
        from io import BytesIO
        response = create_app().test_client().post("/api/evidence", data={"image": (BytesIO(b"no"), "bad.png")})
        self.assertEqual(response.status_code, 400)
