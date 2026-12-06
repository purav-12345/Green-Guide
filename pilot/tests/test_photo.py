import unittest
from green_guide.app import create_app
from green_guide.photo import valid_gtin


class PhotoTests(unittest.TestCase):
    def test_exact_and_unknown(self):
        client = create_app().test_client()
        response = client.post("/api/photo", json={"barcode": "3229820792132"})
        self.assertEqual(response.json["status"], "matched")
        self.assertEqual(response.json["product"]["code"], "3229820792132")
        self.assertEqual(client.post("/api/photo", json={"barcode": "5901234123457"}).json["status"], "unknown")
        self.assertFalse(valid_gtin("3229820792133"))
