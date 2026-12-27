"""home.departures: the bridge keeps clean Entur stops and drops the rest."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "bridge"))
import config  # noqa: E402


class DepartureStops(unittest.TestCase):
    def test_keeps_a_good_stop(self):
        out = config._home({"departures": {"stops": [
            {"id": "NSR:StopPlace:6737", "name": " Vestskrenten ", "limit": 3, "lines": ["79"]}]}})
        self.assertEqual(out["departures"]["stops"], [
            {"id": "NSR:StopPlace:6737", "name": "Vestskrenten", "limit": 3, "lines": ["79"]}])

    def test_keeps_dests_and_min_minutes(self):
        out = config._home({"departures": {"stops": [
            {"id": "NSR:StopPlace:5", "dests": [" Grorud T ", "", 3], "min_minutes": 5},
            {"id": "NSR:StopPlace:6", "min_minutes": 999}]}})
        self.assertEqual(out["departures"]["stops"], [
            {"id": "NSR:StopPlace:5", "min_minutes": 5, "dests": ["Grorud T"]}, {"id": "NSR:StopPlace:6"}])

    def test_keeps_a_trip(self):
        pt = lambda lat, lon: {"lat": lat, "lon": lon, "name": " X "}
        out = config._home({"departures": {"trip": {"from": pt(59.8, 10.7), "to": pt(59.9, 10.6)}}})
        self.assertEqual(out["departures"]["trip"]["to"], {"lat": 59.9, "lon": 10.6, "name": "X"})
        self.assertEqual(out["departures"]["stops"], [])
        bad = config._home({"departures": {"trip": {"from": pt(99, 10.7), "to": pt(59.9, 10.6)}}})
        self.assertNotIn("departures", bad)

    def test_drops_bad_ids_and_values(self):
        out = config._home({"departures": {"stops": [
            {"id": "NSR:StopPlace:1; drop", "name": "x"},
            {"id": "NSR:StopPlace:5", "limit": 99, "lines": [1, "", "L1"]},
            "nope"]}})
        self.assertEqual(out["departures"]["stops"], [{"id": "NSR:StopPlace:5", "lines": ["L1"]}])

    def test_at_most_four_stops(self):
        stops = [{"id": "NSR:StopPlace:%d" % i} for i in range(1, 9)]
        self.assertEqual(len(config._home({"departures": {"stops": stops}})["departures"]["stops"]), 4)

    def test_absent_by_default(self):
        self.assertNotIn("departures", config._home({}))
        self.assertNotIn("departures", config._home({"departures": {"stops": []}}))


if __name__ == "__main__":
    unittest.main()
