from __future__ import annotations

import pytest

from app.extractors.geometry import normalize_points, resample_contour
from app.math_engine.parametric import ExpressionError, compile_expression, evaluate_expression


def test_parametric_expression_evaluates_allowed_math():
    tree = compile_expression("2*sin(t) + pi")
    assert evaluate_expression(tree, 0) == pytest.approx(3.141592653589793)


@pytest.mark.parametrize("expression", ["__import__('os')", "t.__class__", "open('secret')", "sin"])
def test_parametric_expression_rejects_non_math_code(expression: str):
    with pytest.raises(ExpressionError):
        compile_expression(expression)


def test_contour_resampling_and_normalization():
    source = [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)]
    sampled = resample_contour(source, 128)
    normalized = normalize_points(sampled)
    assert len(normalized) == 128
    assert max(point["x"] for point in normalized) == pytest.approx(170)
    assert min(point["y"] for point in normalized) == pytest.approx(-170)
