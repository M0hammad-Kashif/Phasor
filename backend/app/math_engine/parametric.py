"""A bounded AST interpreter for user supplied parametric expressions."""
from __future__ import annotations

import ast
import math
import operator
from collections.abc import Callable

_ALLOWED_BINARY: dict[type[ast.operator], Callable[[float, float], float]] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
}
_ALLOWED_UNARY: dict[type[ast.unaryop], Callable[[float], float]] = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}
_FUNCTIONS: dict[str, Callable[..., float]] = {
    "sin": math.sin, "cos": math.cos, "tan": math.tan,
    "asin": math.asin, "acos": math.acos, "atan": math.atan,
    "sqrt": math.sqrt, "exp": math.exp, "log": math.log,
    "abs": abs, "floor": math.floor, "ceil": math.ceil,
    "min": min, "max": max,
}
_CONSTANTS = {"pi": math.pi, "e": math.e}
_MAX_NODES = 64
_MAX_MAGNITUDE = 1e6


class ExpressionError(ValueError):
    pass


def _valid_constant(value: object) -> bool:
    return type(value) in (int, float) and abs(value) <= _MAX_MAGNITUDE  # type: ignore[arg-type]


def compile_expression(source: str) -> ast.Expression:
    if len(source) > 256:
        raise ExpressionError("Expression is too long (maximum 256 characters).")
    try:
        tree = ast.parse(source, mode="eval")
    except SyntaxError as exc:
        raise ExpressionError("Expression syntax is invalid.") from exc
    nodes = list(ast.walk(tree))
    if len(nodes) > _MAX_NODES:
        raise ExpressionError("Expression is too complex.")
    called_functions = {id(node.func) for node in nodes if isinstance(node, ast.Call)}
    for node in nodes:
        if isinstance(node, ast.BinOp):
            if type(node.op) not in _ALLOWED_BINARY:
                raise ExpressionError("This operator is not allowed.")
        elif isinstance(node, ast.UnaryOp):
            if type(node.op) not in _ALLOWED_UNARY:
                raise ExpressionError("This unary operator is not allowed.")
        elif isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in _FUNCTIONS or node.keywords:
                raise ExpressionError("Only approved math functions may be called.")
        elif isinstance(node, ast.Name):
            if node.id not in {"t", *_FUNCTIONS, *_CONSTANTS}:
                raise ExpressionError(f"Unknown name: {node.id}")
            if node.id in _FUNCTIONS and id(node) not in called_functions:
                raise ExpressionError("Math function names must be called.")
        elif not isinstance(node, (ast.Expression, ast.Load, ast.Constant, ast.operator, ast.unaryop)):
            raise ExpressionError("This expression syntax is not allowed.")
        elif isinstance(node, ast.Constant) and not _valid_constant(node.value):
            raise ExpressionError("Only finite numeric constants are allowed.")
    return tree


def _evaluate(node: ast.AST, t: float) -> float:
    if isinstance(node, ast.Expression):
        return _evaluate(node.body, t)
    if isinstance(node, ast.Constant):
        if not isinstance(node.value, (int, float)):
            raise ExpressionError("Only numeric constants are allowed.")
        return float(node.value)
    if isinstance(node, ast.Name):
        if node.id == "t":
            return t
        if node.id in _CONSTANTS:
            return _CONSTANTS[node.id]
        raise ExpressionError("Math function names must be called.")
    if isinstance(node, ast.UnaryOp):
        return _ALLOWED_UNARY[type(node.op)](_evaluate(node.operand, t))
    if isinstance(node, ast.BinOp):
        left, right = _evaluate(node.left, t), _evaluate(node.right, t)
        if isinstance(node.op, ast.Pow) and abs(right) > 32:
            raise ExpressionError("Exponent magnitude is limited to 32.")
        return _ALLOWED_BINARY[type(node.op)](left, right)
    if isinstance(node, ast.Call):
        if not isinstance(node.func, ast.Name) or node.func.id not in _FUNCTIONS:
            raise ExpressionError("Only approved math functions may be called.")
        fn = _FUNCTIONS[node.func.id]
        args = [_evaluate(arg, t) for arg in node.args]
        if fn in (min, max) and len(args) < 1:
            raise ExpressionError("min and max need at least one argument.")
        return float(fn(*args))
    raise ExpressionError("Unsupported expression node.")


def evaluate_expression(tree: ast.Expression, t: float) -> float:
    try:
        result = _evaluate(tree, t)
    except (ValueError, OverflowError, ZeroDivisionError, TypeError) as exc:
        raise ExpressionError("Expression is undefined at one or more sample points.") from exc
    if not isinstance(result, (int, float)) or not math.isfinite(result) or abs(result) > _MAX_MAGNITUDE:
        raise ExpressionError("Expression result is outside the supported numeric range.")
    return result
