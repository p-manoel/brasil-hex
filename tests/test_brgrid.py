import unittest

import numpy as np

from pipeline.core import brgrid as b


class BrGrid(unittest.TestCase):
    def test_vectorised_matches_scalar(self):
        rng = np.random.default_rng(1)
        x, y = rng.uniform(-50, b.WIDTH + 50, 20000), rng.uniform(-50, b.HEIGHT + 50, 20000)
        self.assertEqual(b.cells_at(x, y).tolist(), [b.GRID.cell_at(p, q) for p, q in zip(x, y)])

    def test_centres_round_trip(self):
        self.assertEqual(b.cells_at(*b.centers()).tolist(), list(range(b.GRID.size)))

    def test_extremes_are_inside(self):
        for lon, lat in [(-73.99, -7.5), (-34.79, -7.15), (-53.4, -33.75), (-60.2, 5.27), (-32.42, -3.85)]:
            x, y = b.to_map(lon, lat)
            self.assertGreaterEqual(int(b.cells_at(x, y)[0]), 0)
            lo, la = b.to_lonlat(x, y)
            self.assertAlmostEqual(float(lo), lon, 6)
            self.assertAlmostEqual(float(la), lat, 6)


if __name__ == "__main__":
    unittest.main()
