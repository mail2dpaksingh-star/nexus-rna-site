"""Offline Evo 2 input tests without model downloads."""
import ast
import pathlib
import unittest

PATH = pathlib.Path(__file__).with_name("worker.py")
TREE = ast.parse(PATH.read_text(encoding="utf-8"))
FUNC = next(n for n in TREE.body if isinstance(n, ast.FunctionDef) and n.name == "validate")
env = {"re": __import__("re")}
exec(compile(ast.Module(body=[FUNC], type_ignores=[]), str(PATH), "exec"), env)
validate = env["validate"]


class Tests(unittest.TestCase):
    def test_valid_snv(self):
        sequence, variants = validate("ACGT" * 8, ["A1G", "C2T"])
        self.assertEqual(len(variants), 2)
        self.assertEqual(len(sequence), 32)

    def test_reference_mismatch(self):
        with self.assertRaises(ValueError):
            validate("ACGT" * 8, ["G1A"])

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            validate("ACGT" * 8, ["A1G", "A1G"])

    def test_ambiguous_dna(self):
        with self.assertRaises(ValueError):
            validate("NNNN" * 8, ["A1G"])

    def test_context_length(self):
        with self.assertRaises(ValueError):
            validate("ACGT", ["A1G"])


if __name__ == "__main__":
    unittest.main()
