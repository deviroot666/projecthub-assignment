import unittest

import constants
from price import with_tax


class PriceTest(unittest.TestCase):
    def test_with_tax(self):
        self.assertEqual(with_tax(100), 110.0)

    def test_rate_constant(self):
        self.assertEqual(constants.TAX_RATE, 0.1)


if __name__ == "__main__":
    unittest.main()
