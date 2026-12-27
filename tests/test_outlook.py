"""home.outlook: the bridge keeps a small clean setting and drops the rest."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "bridge"))
import config  # noqa: E402


class OutlookConfig(unittest.TestCase):
    def test_true_gives_defaults(self):
        self.assertEqual(config._home({"outlook": True})["outlook"], {"hours": 4, "days": 0})

    def test_values_are_kept_in_range(self):
        out = config._home({"outlook": {"hours": 2, "days": 0}})["outlook"]
        self.assertEqual(out, {"hours": 2, "days": 0})

    def test_bad_values_fall_back(self):
        out = config._home({"outlook": {"hours": 99, "days": True}})["outlook"]
        self.assertEqual(out, {"hours": 4, "days": 0})

    def test_off_or_missing(self):
        self.assertNotIn("outlook", config._home({}))
        self.assertNotIn("outlook", config._home({"outlook": {"enabled": False}}))
        self.assertNotIn("outlook", config._home({"outlook": "yes"}))


if __name__ == "__main__":
    unittest.main()
