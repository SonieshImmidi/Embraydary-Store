from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_health_endpoint_is_public() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_library_is_public_without_login() -> None:
    response = client.get("/api/designs")

    assert response.status_code == 503
    assert response.json()["detail"] == "Supabase is not configured on the API."


def test_recent_without_history_is_empty() -> None:
    response = client.get("/api/recent")

    assert response.status_code == 200
    assert response.json() == []


def test_upload_routes_are_disabled() -> None:
    response = client.post("/api/uploads/single")

    assert response.status_code == 404


def test_recent_rejects_malformed_design_ids() -> None:
    response = client.get("/api/recent?ids=not-a-uuid")

    assert response.status_code == 400
