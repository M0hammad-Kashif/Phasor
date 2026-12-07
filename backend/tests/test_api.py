from __future__ import annotations


def test_health_reports_database(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["database"] == "ok"


def test_parametric_endpoint_returns_normalized_points(client):
    response = client.post("/api/v1/extract/parametric", json={"x_expression": "120*cos(t)", "y_expression": "80*sin(t)", "samples": 128})
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "parametric"
    assert body["count"] == 128
    assert max(abs(p["x"]) for p in body["points"]) <= 170.001


def test_parametric_rejects_code_execution(client):
    response = client.post("/api/v1/extract/parametric", json={"x_expression": "__import__('os').system('whoami')", "y_expression": "t"})
    assert response.status_code == 422


def test_svg_extracts_shape_and_rejects_scripts(client):
    good = client.post("/api/v1/extract/svg", json={"svg": '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="0" cy="0" r="50"/></svg>', "samples": 128})
    assert good.status_code == 200
    assert good.json()["count"] == 128
    bad = client.post("/api/v1/extract/svg", json={"svg": '<svg><script>alert(1)</script></svg>'})
    assert bad.status_code == 422


def test_svg_import_accepts_documents_with_many_vector_paths(client):
    paths = "".join(f'<path d="M{i},0 L{i + 1},0 L{i},1 Z"/>' for i in range(140))
    response = client.post(
        "/api/v1/extract/svg",
        json={"svg": f'<svg xmlns="http://www.w3.org/2000/svg">{paths}</svg>', "samples": 128},
    )
    assert response.status_code == 200
    assert response.json()["count"] == 128


def test_svg_import_flattens_group_transforms_and_connects_paths(client):
    svg = '''<svg xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(20, 10) scale(2)">
        <path d="M0 0 L10 0 L10 10 Z"/>
        <path d="M30 0 L40 0 L40 10 Z"/>
      </g>
    </svg>'''
    response = client.post("/api/v1/extract/svg", json={"svg": svg, "samples": 128})
    assert response.status_code == 200
    assert response.json()["count"] == 128


def test_share_round_trip_gallery_and_like(client):
    payload = {"title": "Test curve", "tag": "Math", "points": [{"x": 0, "y": 0}, {"x": 40, "y": 0}, {"x": 0, "y": 40}], "config": {"harmonics": 12, "filterMode": "lowpass"}}
    created = client.post("/api/v1/shares", json=payload)
    assert created.status_code == 201
    project = created.json()
    slug = project["slug"]
    loaded = client.get(f"/api/v1/shares/{slug}")
    assert loaded.status_code == 200
    assert loaded.json()["config"] == payload["config"]
    gallery = client.get("/api/v1/gallery", params={"sort": "popular", "tag": "Math"})
    assert gallery.status_code == 200
    assert gallery.json()["items"][0]["slug"] == slug
    liked = client.post(f"/api/v1/shares/{slug}/like")
    assert liked.json()["likes"] == 1


def test_share_config_size_is_bounded(client):
    payload = {
        "title": "Large config",
        "points": [{"x": 0, "y": 0}, {"x": 1, "y": 0}, {"x": 0, "y": 1}],
        "config": {"oversized": "x" * 33_000},
    }
    assert client.post("/api/v1/shares", json=payload).status_code == 422


def test_share_creation_is_rate_limited(client):
    payload = {"title": "Rate test", "points": [{"x": 0, "y": 0}, {"x": 1, "y": 0}, {"x": 0, "y": 1}]}
    responses = [client.post("/api/v1/shares", json=payload) for _ in range(12)]
    assert any(response.status_code == 429 for response in responses)
