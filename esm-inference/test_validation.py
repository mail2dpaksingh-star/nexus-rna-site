"""Offline checks: no model downloads and no synthetic inference output."""
import ast
import pathlib
import unittest

SOURCE = pathlib.Path(__file__).with_name("worker.py")
tree = ast.parse(SOURCE.read_text(encoding="utf-8"))
node = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "parse_input")
namespace = {"AMINO": "ACDEFGHIKLMNPQRSTVWY", "MAX_RESIDUES": 1022, "re": __import__("re")}
exec(compile(ast.Module(body=[node], type_ignores=[]), str(SOURCE), "exec"), namespace)
parse_input = namespace["parse_input"]


class Validation(unittest.TestCase):
    def test_valid(self):
        seq, variants = parse_input("ACDEFG", ["A1G", "C2A", "C2D"])
        self.assertEqual(seq, "ACDEFG")
        self.assertEqual(len(variants), 3)

    def test_reference_mismatch(self):
        with self.assertRaises(ValueError):
            parse_input("ACDEFG", ["G1A"])

    def test_reject_duplicate(self):
        with self.assertRaises(ValueError):
            parse_input("ACDEFG", ["A1G", "A1G"])

    def test_no_change(self):
        with self.assertRaises(ValueError):
            parse_input("ACDEFG", ["A1A"])

    def test_max_length(self):
        with self.assertRaises(ValueError):
            parse_input("A" * 1023, ["A1C"])


if __name__ == "__main__":
    unittest.main()
