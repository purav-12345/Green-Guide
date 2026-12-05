"""Check ranking behavior against a small, explicitly synthetic preference matrix."""
import unittest

from recommender import rank_interactions


class RecommenderTest(unittest.TestCase):
    def test_overlap_retrieval_excludes_seen_and_disconnected_products(self):
        rows = [
            {"owner": owner, "code": code, "kind": kind}
            for owner, code, kind in [
                ("target", "oats", "basket"),
                ("peer-a", "oats", "view"),
                ("peer-a", "soy", "favorite"),
                ("peer-b", "oats", "basket"),
                ("peer-b", "soy", "basket"),
                ("isolated", "almond", "favorite"),
            ]
        ]
        self.assertEqual(rank_interactions(rows, "target"), ["soy"])
        self.assertEqual(rank_interactions(rows, "isolated"), [])
        self.assertEqual(rank_interactions(rows[:3], "target"), [])
