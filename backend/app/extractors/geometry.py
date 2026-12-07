from __future__ import annotations

import itertools
import math
from collections.abc import Sequence


def normalize_points(points: Sequence[tuple[float, float]], max_extent: float = 340.0) -> list[dict[str, float]]:
    if len(points) < 3:
        raise ValueError("A contour needs at least three points.")
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    center_x = (min(xs) + max(xs)) / 2
    center_y = (min(ys) + max(ys)) / 2
    extent = max(max(xs) - min(xs), max(ys) - min(ys), 1e-9)
    scale = max_extent / extent
    result = [{"x": (x - center_x) * scale, "y": (y - center_y) * scale} for x, y in points]
    if any(not math.isfinite(p["x"]) or not math.isfinite(p["y"]) for p in result):
        raise ValueError("Contour contains non-finite coordinates.")
    return result


def resample_contour(points: Sequence[tuple[float, float]], count: int = 1024) -> list[tuple[float, float]]:
    if len(points) < 3:
        raise ValueError("A contour needs at least three points.")
    closed = list(points) if points[0] == points[-1] else [*points, points[0]]
    cumulative = [0.0]
    for a, b in itertools.pairwise(closed):
        cumulative.append(cumulative[-1] + math.dist(a, b))
    total = cumulative[-1]
    if not total:
        raise ValueError("Contour length is zero.")
    result: list[tuple[float, float]] = []
    segment = 1
    for i in range(count):
        target = total * i / count
        while segment < len(cumulative) - 1 and cumulative[segment] < target:
            segment += 1
        span = cumulative[segment] - cumulative[segment - 1]
        f = (target - cumulative[segment - 1]) / span if span else 0
        a, b = closed[segment - 1], closed[segment]
        result.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    return result
