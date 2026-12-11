import unittest

from rounding import score


class RoundingTest(unittest.TestCase):
    def test_score_is_three(self):
        self.assertEqual(score(2), 3)

    def test_score_is_four(self):
        self.assertEqual(score(2), 4)


if __name__ == "__main__":
    unittest.main()
