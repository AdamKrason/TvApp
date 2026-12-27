import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "bridge"))
import config


class SceneShuffleSettingTests(unittest.TestCase):
    def test_home_config_keeps_a_boolean(self):
        for value in (True, False):
            with self.subTest(value=value):
                self.assertEqual(config._home({"scene_shuffle": value})["scene_shuffle"], value)

    def test_home_config_ignores_anything_else(self):
        for value in ("true", 1, 0, None, [], {}):
            with self.subTest(value=value):
                self.assertNotIn("scene_shuffle", config._home({"scene_shuffle": value}))

    def test_home_config_leaves_it_out_by_default(self):
        self.assertNotIn("scene_shuffle", config._home({}))


if __name__ == "__main__":
    unittest.main()
