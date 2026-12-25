"""读 CloudFormation 模板给断言用：短标签转成长格式，断言只需认一种写法。"""

import os

import yaml

CFN_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cfn")


class _Loader(yaml.SafeLoader):
    pass


def _construct(loader, suffix, node):
    if isinstance(node, yaml.ScalarNode):
        value = loader.construct_scalar(node)
    elif isinstance(node, yaml.SequenceNode):
        value = loader.construct_sequence(node, deep=True)
    else:
        value = loader.construct_mapping(node, deep=True)
    if suffix in ("Ref", "Condition"):
        return {suffix: value}
    if suffix == "GetAtt" and isinstance(value, str):
        value = value.split(".", 1)
    return {"Fn::" + suffix: value}


_Loader.add_multi_constructor("!", _construct)


def load(name: str) -> dict:
    """name 是 infra/cfn/ 下的文件名（如 "base.yaml"）；绝对路径原样使用。"""
    with open(os.path.join(CFN_DIR, name), encoding="utf-8") as f:
        return yaml.load(f, Loader=_Loader)
