import unittest

from wordcount import count_words


class WordCountTest(unittest.TestCase):
    def test_spaces(self):
        self.assertEqual(count_words("a b  c"), 3)

    def test_empty(self):
        self.assertEqual(count_words(""), 0)

    def test_korean_and_newline(self):
        self.assertEqual(count_words("안녕 하세요\n반가워요"), 3)


if __name__ == "__main__":
    unittest.main()
