from __future__ import annotations

import io
import itertools
import math
import re
import xml.etree.ElementTree as ET
from typing import Annotated, Any

import cv2
import numpy as np
from fastapi import APIRouter, File, HTTPException, UploadFile
from PIL import Image, ImageDraw, ImageFont
from pydantic import BaseModel, Field
from svgpathtools import parse_path

from app.extractors.geometry import normalize_points, resample_contour
from app.math_engine.parametric import ExpressionError, compile_expression, evaluate_expression

router = APIRouter(prefix="/extract", tags=["extract"])
MAX_SAMPLES = 4096
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_SVG_CHARS = 4_500_000
MAX_SVG_ELEMENTS = 10_000
MAX_SVG_PATH_COMMANDS = 250_000
MAX_SVG_CONTOURS = 5_000


class ParametricRequest(BaseModel):
    x_expression: str = Field(min_length=1, max_length=256)
    y_expression: str = Field(min_length=1, max_length=256)
    samples: int = Field(default=512, ge=64, le=MAX_SAMPLES, allow_inf_nan=False)
    start: float = Field(default=0, ge=-100 * math.pi, le=100 * math.pi, allow_inf_nan=False)
    end: float = Field(default=2 * math.pi, ge=-100 * math.pi, le=100 * math.pi, allow_inf_nan=False)


class TextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=24)


class SvgRequest(BaseModel):
    svg: str = Field(min_length=1, max_length=MAX_SVG_CHARS)
    samples: int = Field(default=1024, ge=64, le=MAX_SAMPLES)


class PointResponse(BaseModel):
    source: str
    points: list[dict[str, float]]
    count: int


def _response(source: str, points: list[tuple[float, float]]) -> PointResponse:
    try:
        sampled = resample_contour(points, min(MAX_SAMPLES, max(64, len(points))))
        normalized = normalize_points(sampled)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return PointResponse(source=source, points=normalized, count=len(normalized))


@router.post("/parametric", response_model=PointResponse)
def extract_parametric(payload: ParametricRequest) -> PointResponse:
    try:
        x_tree = compile_expression(payload.x_expression)
        y_tree = compile_expression(payload.y_expression)
        span = payload.end - payload.start
        if span == 0:
            raise ExpressionError("Start and end must differ.")
        points = []
        for i in range(payload.samples):
            t = payload.start + span * i / payload.samples
            points.append((evaluate_expression(x_tree, t), evaluate_expression(y_tree, t)))
        return _response("parametric", points)
    except ExpressionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def _number(value: str | None, default: float = 0.0) -> float:
    if value is None:
        return default
    match = re.match(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?", value.strip())
    if not match:
        return default
    return float(match.group(0))


def _svg_element_points(element: ET.Element, samples: int) -> list[tuple[float, float]]:
    name = _local_name(element.tag)
    attr = element.attrib
    if name == "path":
        data = attr.get("d", "")
        if not data or len(data) > 20_000 or len(re.findall(r"[MmLlHhVvCcSsQqTtAaZz]", data)) > 4096:
            return []
        path = parse_path(data)
        length = path.length(error=1e-3)
        if length <= 0:
            return []
        return [(point.real, point.imag) for i in range(samples) for point in (path.point(path.ilength(length * i / samples)),)]
    if name in {"polygon", "polyline"}:
        values = re.findall(r"[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?", attr.get("points", ""))
        coords = list(zip(map(float, values[::2]), map(float, values[1::2])))
        if name == "polygon" and coords:
            coords.append(coords[0])
        return coords
    if name in {"rect", "image"}:
        x, y = _number(attr.get("x")), _number(attr.get("y"))
        w, h = _number(attr.get("width")), _number(attr.get("height"))
        return [(x, y), (x+w, y), (x+w, y+h), (x, y+h), (x, y)] if w and h else []
    if name in {"circle", "ellipse"}:
        cx, cy = _number(attr.get("cx")), _number(attr.get("cy"))
        rx = _number(attr.get("r"), 0) if name == "circle" else _number(attr.get("rx"), 0)
        ry = rx if name == "circle" else _number(attr.get("ry"), 0)
        if not rx or not ry:
            return []
        return [(cx + rx * math.cos(2 * math.pi * i / samples), cy + ry * math.sin(2 * math.pi * i / samples)) for i in range(samples)]
    return []


def _sample_path(path: Any, samples: int) -> list[tuple[float, float]]:
    return [
        (point.real, point.imag)
        for i in range(samples)
        # Final arc-length resampling below evens out this cheap parameter-space sample.
        for point in (path.point(i / samples),)
    ]


Matrix = tuple[float, float, float, float, float, float]
_IDENTITY: Matrix = (1, 0, 0, 1, 0, 0)


def _multiply_matrix(left: Matrix, right: Matrix) -> Matrix:
    a, b, c, d, e, f = left
    g, h, i, j, k, m = right
    return (a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*m+e, b*k+d*m+f)


def _parse_transform(value: str | None) -> Matrix:
    result = _IDENTITY
    if not value:
        return result
    transform_pattern = re.compile(r"([A-Za-z]+)\s*\(([^)]*)\)")
    matches = list(transform_pattern.finditer(value))
    if not matches or re.sub(transform_pattern, "", value).strip(" ,\t\r\n"):
        raise ValueError("Invalid SVG transform.")
    number_pattern = re.compile(r"[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?")
    for match in matches:
        values_text = match.group(2)
        values = [float(item) for item in number_pattern.findall(values_text)]
        if re.sub(number_pattern, "", values_text).strip(" ,\t\r\n") or any(not math.isfinite(item) or abs(item) > 1e6 for item in values):
            raise ValueError("Invalid SVG transform values.")
        name = match.group(1).lower()
        if name == "matrix" and len(values) == 6:
            operation = tuple(values)
        elif name == "translate" and len(values) in {1, 2}:
            operation = (1, 0, 0, 1, values[0], values[1] if len(values) == 2 else 0)
        elif name == "scale" and len(values) in {1, 2}:
            operation = (values[0], 0, 0, values[-1], 0, 0)
        elif name == "rotate" and len(values) in {1, 3}:
            angle = math.radians(values[0])
            cosine, sine = math.cos(angle), math.sin(angle)
            rotation: Matrix = (cosine, sine, -sine, cosine, 0, 0)
            if len(values) == 3:
                cx, cy = values[1:]
                operation = _multiply_matrix(_multiply_matrix((1, 0, 0, 1, cx, cy), rotation), (1, 0, 0, 1, -cx, -cy))
            else:
                operation = rotation
        elif name in {"skewx", "skewy"} and len(values) == 1:
            tangent = math.tan(math.radians(values[0]))
            operation = (1, 0, tangent, 1, 0, 0) if name == "skewx" else (1, tangent, 0, 1, 0, 0)
        else:
            raise ValueError("Unsupported SVG transform.")
        result = _multiply_matrix(result, operation)  # type: ignore[arg-type]
    return result


def _apply_matrix(points: list[tuple[float, float]], matrix: Matrix) -> list[tuple[float, float]]:
    a, b, c, d, e, f = matrix
    return [(a*x+c*y+e, b*x+d*y+f) for x, y in points]


def _element_matrices(root: ET.Element) -> dict[int, Matrix]:
    matrices: dict[int, Matrix] = {}
    stack = [(root, _IDENTITY)]
    while stack:
        element, parent = stack.pop()
        try:
            matrix = _multiply_matrix(parent, _parse_transform(element.attrib.get("transform")))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="SVG contains an invalid or unsupported transform.") from exc
        matrices[id(element)] = matrix
        stack.extend((child, matrix) for child in element)
    return matrices


def _connect_contours(contours: list[tuple[float, list[tuple[float, float]]]]) -> list[tuple[float, float]]:
    if not contours:
        return []
    remaining = contours.copy()
    current_index = max(range(len(remaining)), key=lambda index: remaining[index][0])
    _, first = remaining.pop(current_index)
    connected = first.copy()
    greedy_searches = min(512, len(remaining))
    for _ in range(greedy_searches):
        endpoint = connected[-1]
        next_index = -1
        reverse = False
        best_distance = math.inf
        for index, (_, contour) in enumerate(remaining):
            start_distance = math.dist(endpoint, contour[0])
            end_distance = math.dist(endpoint, contour[-1])
            if start_distance < best_distance:
                next_index, reverse, best_distance = index, False, start_distance
            if end_distance < best_distance:
                next_index, reverse, best_distance = index, True, end_distance
        _, contour = remaining.pop(next_index)
        connected.extend(reversed(contour) if reverse else contour)
    # Keep every remaining contour while bounding the quadratic nearest-neighbour work.
    for _, contour in remaining:
        reverse = math.dist(connected[-1], contour[-1]) < math.dist(connected[-1], contour[0])
        connected.extend(reversed(contour) if reverse else contour)
    return connected


@router.post("/svg", response_model=PointResponse)
def extract_svg(payload: SvgRequest) -> PointResponse:
    if re.search(r"<!\s*(?:DOCTYPE|ENTITY)", payload.svg, flags=re.IGNORECASE):
        raise HTTPException(status_code=422, detail="SVG document type and entity declarations are not allowed.")
    try:
        root = ET.fromstring(payload.svg)
    except ET.ParseError as exc:
        raise HTTPException(status_code=422, detail="SVG markup is invalid.") from exc
    elements = list(root.iter())
    if len(elements) > MAX_SVG_ELEMENTS:
        raise HTTPException(status_code=422, detail=f"SVG contains too many elements (maximum {MAX_SVG_ELEMENTS}).")
    for element in elements:
        tag = _local_name(element.tag)
        if tag in {"script", "foreignobject", "iframe", "object", "embed", "use", "animate", "set"}:
            raise HTTPException(status_code=422, detail=f"SVG element '{tag}' is not allowed.")
        for key, value in element.attrib.items():
            if key.lower().startswith("on") or (key.lower().endswith("href") and not value.startswith("#")):
                raise HTTPException(status_code=422, detail="Script and external resource attributes are not allowed in SVG.")
    matrices = _element_matrices(root)
    candidates: list[tuple[float, Any, list[tuple[float, float]] | None, Matrix]] = []
    total_path_commands = 0
    for element in elements:
        if _local_name(element.tag) == "path":
            data = element.attrib.get("d", "")
            command_count = len(re.findall(r"[MmLlHhVvCcSsQqTtAaZz]", data))
            total_path_commands += command_count
            if total_path_commands > MAX_SVG_PATH_COMMANDS:
                raise HTTPException(status_code=422, detail="SVG path data is too complex to import safely.")
            if not data or len(data) > 20_000 or command_count > 4096:
                continue
            try:
                path = parse_path(data)
            except (ValueError, ZeroDivisionError, OverflowError):
                continue
            if len(path):
                matrix = matrices[id(element)]
                estimate = _apply_matrix(_sample_path(path, min(32, payload.samples)), matrix)
                transformed_length = sum(math.dist(a, b) for a, b in itertools.pairwise([*estimate, estimate[0]]))
                candidates.append((transformed_length, path, None, matrix))
            continue
        try:
            # Low-cost perimeter estimates are enough to compare primitive shapes.
            points = _svg_element_points(element, min(payload.samples, 64))
        except (ValueError, ZeroDivisionError, OverflowError) as exc:
            raise HTTPException(status_code=422, detail="An SVG path could not be sampled.") from exc
        if len(points) >= 3:
            matrix = matrices[id(element)]
            points = _apply_matrix(points, matrix)
            length = sum(math.dist(a, b) for a, b in itertools.pairwise([*points, points[0]]))
            if length > 0:
                candidates.append((length, None, points, matrix))
    if not candidates:
        raise HTTPException(status_code=422, detail="No supported path or shape was found in the SVG.")
    try:
        # Preserve multi-path drawings and connect contours from nearest endpoints.
        candidates.sort(key=lambda candidate: candidate[0], reverse=True)
        candidates = candidates[:MAX_SVG_CONTOURS]
        total_length = sum(length for length, _, _, _ in candidates)
        point_budget = min(MAX_SAMPLES * 4, max(payload.samples * 4, len(candidates) * 2))
        extra_budget = max(0, point_budget - 2 * len(candidates))
        contours = []
        for length, path, shape, matrix in candidates:
            count = 2 + int(extra_budget * length / total_length)
            points = _apply_matrix(_sample_path(path, count), matrix) if path is not None else (shape or [])
            if len(points) >= 2:
                contours.append((length, points))
        contour = _connect_contours(contours)
        sampled = resample_contour(contour, payload.samples)
        return PointResponse(source="svg", points=normalize_points(sampled), count=len(sampled))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/text", response_model=PointResponse)
def extract_text(payload: TextRequest) -> PointResponse:
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Enter at least one visible character.")
    try:
        font = ImageFont.load_default(size=180)
        probe = Image.new("L", (1, 1), 0)
        draw = ImageDraw.Draw(probe)
        bounds = draw.textbbox((0, 0), text, font=font, stroke_width=1)
    except (UnicodeEncodeError, OSError) as exc:
        raise HTTPException(status_code=422, detail="This character is not supported by the bundled font.") from exc
    width, height = max(1, bounds[2] - bounds[0]), max(1, bounds[3] - bounds[1])
    if width * height > 12_000_000:
        raise HTTPException(status_code=422, detail="Text is too wide to render.")
    mask = Image.new("L", (int(width + 48), int(height + 48)), 0)
    ImageDraw.Draw(mask).text((24 - bounds[0], 24 - bounds[1]), text, font=font, fill=255, stroke_width=1, stroke_fill=255)
    binary: Any = np.array(mask, dtype=np.uint8)
    # Bridge normal letter spacing into a readable single silhouette while keeping word gaps.
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 11))
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel)
    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        raise HTTPException(status_code=422, detail="No visible glyphs were produced.")
    contour = max(contours, key=cv2.contourArea)
    points = [(float(point[0][0]), float(point[0][1])) for point in contour]
    try:
        sampled = resample_contour(points, 1024)
        return PointResponse(source="text", points=normalize_points(sampled), count=len(sampled))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Text silhouette could not be sampled.") from exc


@router.post("/image", response_model=PointResponse)
async def extract_image(file: Annotated[UploadFile, File()], low_threshold: int = 70, high_threshold: int = 160) -> PointResponse:
    if low_threshold < 0 or high_threshold > 255 or low_threshold >= high_threshold:
        raise HTTPException(status_code=422, detail="Canny thresholds must satisfy 0 ≤ low < high ≤ 255.")
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image uploads are limited to 5 MB.")
    try:
        with Image.open(io.BytesIO(raw)) as probe:
            if probe.width * probe.height > 20_000_000:
                raise HTTPException(status_code=413, detail="Image dimensions exceed the 20 megapixel limit.")
            probe.verify()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=415, detail="File is not a supported raster image.") from exc
    data = np.frombuffer(raw, dtype=np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_GRAYSCALE)
    if image is None:
        raise HTTPException(status_code=415, detail="File is not a supported raster image.")
    height, width = image.shape[:2]
    if width * height > 20_000_000:
        raise HTTPException(status_code=413, detail="Image dimensions exceed the 20 megapixel limit.")
    blurred = cv2.GaussianBlur(image, (5, 5), 0)
    edges = cv2.Canny(blurred, low_threshold, high_threshold)
    contours, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    if not contours:
        raise HTTPException(status_code=422, detail="No edges were detected. Try adjusting the image or thresholds.")
    contour = max(contours, key=lambda c: cv2.arcLength(c, True))
    points = [(float(point[0][0]), float(point[0][1])) for point in contour]
    try:
        sampled = resample_contour(points, 1024)
        return PointResponse(source="image", points=normalize_points(sampled), count=len(sampled))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Detected contour could not be resampled.") from exc
