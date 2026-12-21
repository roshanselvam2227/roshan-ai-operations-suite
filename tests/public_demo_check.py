"""Public demo acceptance tests. Run separately from local-mode tests."""
import hashlib
import os
from pathlib import Path
import sys
import tempfile
import time
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
HOST = "roshan-test.onrender.com"
BASE = "https://" + HOST


def digest():
    return {p.name: hashlib.sha256(p.read_bytes()).digest()
            for p in (ROOT / "data").iterdir() if p.is_file()}


def run(store):
    os.environ.update(RENDER_EXTERNAL_HOSTNAME=HOST, ROSHAN_LOCAL_STORE=store)
    import hosted  # sets the public mode and numerical thread limits before imports
    import server
    import public_demo as demo
    import warehouse_review

    assert server.PUBLIC and demo.hostname() == HOST
    before = digest()
    headers = {"X-Roshan": "2", "Origin": BASE}

    def client():
        return TestClient(server.app, base_url=BASE, headers=headers)

    def post(who, path, **obj):
        res = who.post("/api/" + path, json=obj)
        assert res.status_code == 200, (path, res.text[:150])
        return res.json()

    with client() as a, client() as b, patch("knowledge_answers.HTTPConnection",
                                           side_effect=AssertionError("Unexpected model connection")):
        assert a.get("/api/health").status_code == 200
        assert a.get("/api/overview").status_code == 401
        assert a.get("/", headers={"host": "other.invalid"}).status_code == 403
        page = a.get("/")
        assert 'data-demo="public"' in page.text and "no-store" in page.headers["cache-control"]
        cookie = page.headers["set-cookie"].lower()
        assert all(k in cookie for k in ("httponly", "secure", "samesite=lax", "path=/"))
        b.get("/")
        assert a.cookies[demo.COOKIE] != b.cookies[demo.COOKIE]
        assert a.get("/api/briefing").json()["focus"] == "RM-010"
        assert a.get("/api/overview").json()["sales"] == 2332824.84
        assert "32,093" in post(a, "ask", question="How many units sold in July?")["answer"]
        assert "sklearn" not in sys.modules and "pandas" not in sys.modules
        items = a.get("/api/inventory").json()["items"]
        assert len(items) == 20 and sum(s["available"] for s in items) == 8119
        hinges = next(s for s in items if s["code"] == "RM-005")
        assert hinges["available"] == 198 and hinges["incoming"] == 1250
        assert "RM-005" in post(a, "inventory/report", codes=["RM-005"])["file"]
        print("PASS briefing, central assistant, lazy loading, inventory and export")
        for path in ("analyst/upload", "documents/upload"):
            assert a.post("/api/" + path, files={"file": ("example.txt", b"fiction")}).status_code == 404
        for path in ("/data/products.csv", "/backend/server.py", "/.git/config", "/.env", "/docs", "/openapi.json"):
            assert a.get(path).status_code == 404
        assert a.post("/api/ask", json={}, headers={"Origin": "https://another.invalid"}).status_code == 403
        assert a.post("/api/ask", json={"question": "x" * 33000}).status_code == 413
        assert a.get("/api/options").json()["models"] == []
        docs = a.get("/api/documents").json()["docs"]
        assert len(docs) == 3 and all(d["shared"] for d in docs)
        assert a.post("/api/documents/read", json={"uid": docs[0]["uid"], "remove": True}).status_code == 403
        assert a.post("/api/documents/ask", json={"question": "Approval?", "model": "unavailable"}).status_code == 403
        assert a.post("/api/workflow/start", json={"problem": "Stock", "model": "unavailable"}).status_code == 403
        result = post(a, "documents/ask", question="Who approves a purchase order for RM 6,000?")
        assert "Operations Manager" in result["text"] and "procurement" in result["reference"]
        print("PASS demo restrictions, source attribution and external model block")
        sheet = post(a, "analyst/preview", sample="Demand & sales")
        assert b.post("/api/analyst/analyse", json={"token": sheet["token"]}).status_code == 400
        data = post(a, "analyst/analyse", token=sheet["token"])
        assert data["count"] == 3660 and data["flags"]["count"] > 0
        assert b.post("/api/analyst/report", json={"token": data["token"]}).status_code == 400
        assert "<html" in post(a, "analyst/report", token=data["token"])["file"]
        print("PASS analysis, anomaly model, sheet and report isolation")
        job = post(a, "workflow/start", problem="Review the next purchase for RM-005")
        for act in ("read", "cancel", "report"):
            assert b.post("/api/workflow/progress", json={**job, "action": act}).status_code == 400
        for _ in range(60):
            state = post(a, "workflow/progress", **job)
            if state["done"]:
                break
            time.sleep(.25)
        assert state["done"] and not state["error"] and len(state["events"]) == 10
        assert "<html" in post(a, "workflow/progress", **job, action="report")["file"]
        print("PASS workflow, progress, cancellation and report isolation")
        lab = a.get("/api/benchmark").json()
        assert len(lab["questions"]) == 20 and lab["entries"] == []
        assert [m["matched"] for m in lab["review"]["models"]] == [4, 4]
        assert "8,119" in post(a, "benchmark", action="review_report")["file"]
        run = post(a, "benchmark", action="create", name="Q01", models=["ChatGPT", "Google Gemini"])
        for name, record in zip(run["run"]["models"], warehouse_review.review()["models"], strict=True):
            post(a, "benchmark", action="save", run=run["run"]["id"], model=name,
                 number=1, entry={"answer": record["answer"]})
        assert len(a.get("/api/benchmark").json()["entries"]) == 2
        assert b.get("/api/benchmark").json()["entries"] == []
        assert len(b.get("/api/benchmark").json()["runs"]) == 1
        assert len(a.get("/api/benchmark").json()["runs"]) == 2
        guest = demo.visitors[a.cookies[demo.COOKIE]]
        guest.used -= demo.TTL + 1
        assert a.get("/api/benchmark").status_code == 401
        a.get("/")
        assert not a.get("/api/benchmark").json()["entries"]
        print("PASS genuine reviewed pair, editable comparison isolation and expiry")
        assert digest() == before and not list(Path(store).iterdir())
        print("PASS no changes to company files or local libraries")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temp:
        run(temp)
