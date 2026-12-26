import os
import tempfile
import unittest

import cfn


class LoadTest(unittest.TestCase):
    def test_short_tags_become_long_form(self):
        with tempfile.NamedTemporaryFile("w", suffix=".yaml", delete=False) as f:
            f.write(
                "A: !Ref X\n"
                "B: !Sub 'a-${X}'\n"
                "C: !GetAtt Role.Arn\n"
                "D: !If [Cond, !Ref X, !Ref 'AWS::NoValue']\n"
                "E: !Condition Cond\n"
                "F: !Join [',', !Split [',', !GetAZs '']]\n"
            )
        self.addCleanup(os.unlink, f.name)
        self.assertEqual(
            cfn.load(f.name),
            {
                "A": {"Ref": "X"},
                "B": {"Fn::Sub": "a-${X}"},
                "C": {"Fn::GetAtt": ["Role", "Arn"]},
                "D": {"Fn::If": ["Cond", {"Ref": "X"}, {"Ref": "AWS::NoValue"}]},
                "E": {"Condition": "Cond"},
                "F": {"Fn::Join": [",", {"Fn::Split": [",", {"Fn::GetAZs": ""}]}]},
            },
        )

    def test_relative_name_is_under_infra_cfn(self):
        with self.assertRaises(FileNotFoundError) as ctx:
            cfn.load("nope.yaml")
        self.assertTrue(ctx.exception.filename.endswith(os.path.join("infra", "cfn", "nope.yaml")))


if __name__ == "__main__":
    unittest.main()
