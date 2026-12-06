import unittest
from green_guide.app import create_app
from green_guide.receipt import receipt_total


class ReceiptTests(unittest.TestCase):
    def test_barcode_matching_respects_quantities(self):
        client = create_app().test_client()
        code = "3229820792132"
        result = client.post("/api/receipt", json={
            "lines": [f"{code} 2.30", f"{code} 2.30", "Unrelated flower 1.50", "Total 6.10"],
            "planned": [{"code": code, "quantity": 1}],
        }).json
        self.assertEqual(result["detected_total_cents"], 610)
        self.assertEqual(result["suggested_rows"], 1)

    def test_indonesian_total_format(self):
        self.assertEqual(receipt_total(["subtotal 5.000", "GRAND TOTAL 28.000"], "IDR"), 28000)
