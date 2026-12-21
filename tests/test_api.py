"""Local API and document workflow checks."""

import unittest
import tempfile
from pathlib import Path
import time
import os
import csv
import io
import server
import analytics
import assistants
import laboratory
from fastapi.testclient import TestClient
from fixtures import order_inputs
from fixtures import CASES, inputs


class LocalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.original = assistants.LIBRARY, laboratory.DB
        assistants.LIBRARY = Path(cls.temp.name) / "docs"
        laboratory.DB = Path(cls.temp.name) / "lab.sqlite"
        cls.c = TestClient(
            server.app, base_url=f"http://127.0.0.1:{server.PORT}", headers={"X-Roshan": "2"}
        )

    @classmethod
    def tearDownClass(cls):
        cls.c.close()
        assistants.LIBRARY, laboratory.DB = cls.original
        cls.temp.cleanup()

    def post(self, path, **body):
        res = self.c.post("/api/" + path, json=body)
        self.assertEqual(res.status_code, 200, res.text[:200])
        return res.json()

    def test_stock_parity(self):
        d = self.c.get("/api/overview").json()
        self.assertEqual(
            (d["units"], d["low"], d["sales"], d["value"]), (175912, 2, 2332824.84, 80924.63)
        )
        months = d["monthly"]
        self.assertEqual([m["month"] for m in months], [f"2026-{i:02d}" for i in range(6, 12)])
        self.assertEqual(sum(m["units"] for m in months), d["units"])
        self.assertEqual(sum(m["sen"] for m in months), round(d["sales"] * 100))
        self.assertEqual(months[0]["sen"], 36288377)
        v = self.c.get("/api/inventory").json()
        rows = v["items"]
        self.assertEqual([r["code"] for r in rows if r["low"]], ["RM-005", "RM-014"])
        self.assertEqual(sum(r["forecast"] for r in rows), 31711)
        due = [r for r in rows if r["due"]]
        self.assertEqual(
            (len(due), sum(r["quantity"] for r in due), sum(r["quantity"] * r["cost_sen"] for r in due)),
            (6, 2567, 4109450),
        )
        self.assertEqual(
            [round(v["quality"][k], 1) for k in ("wape", "baseline_wape", "daily_wape")],
            [14.1, 20.4, 42.7],
        )
        report = self.post("inventory/report", codes=["RM-005"])["file"]
        self.assertEqual(list(csv.DictReader(io.StringIO(report)))[0]["product_id"], "RM-005")

    def test_tables(self):
        for name in analytics.samples:
            info = self.post("analyst/preview", sample=name)
            v = self.post("analyst/analyse", token=info["token"])
            self.assertIn("<html", self.post("analyst/report", token=v["token"])["file"])
            if name == "Demand & sales":
                self.assertEqual(v["kpis"][0][1], "RM 2,332,824.84")
                self.assertGreater(v["flags"]["count"], 0)
                self.assertIn(
                    "27,638",
                    self.post(
                        "analyst/ask", token=v["token"], question="Which product is selling the most?"
                    )["message"],
                )
                r = self.post(
                    "analyst/analyse",
                    token=info["token"],
                    field="product_id",
                    value="RM-009",
                    date="date",
                    start="2026-10-01",
                    end="2026-10-31",
                )
                self.assertEqual(r["count"], 31)

    def test_spreadsheets(self):
        for name, data in [
            ("book.xlsx", order_inputs()[1]),
            ("a.csv", b"Branch,Revenue\nNorth,100\nSouth,120"),
        ]:
            doc = self.c.post("/api/analyst/upload", files={"file": (name, data)}).json()
            v = self.post("analyst/analyse", token=doc["token"])
            self.assertEqual(
                self.post(
                    "analyst/chart", token=v["token"], metric="Revenue", group="Branch", agg="sum"
                )["points"],
                [["South", 120], ["North", 100]],
            )
            if name.endswith("xlsx"):
                self.assertEqual(
                    self.post("analyst/preview", token=doc["token"], sheet="Orders")["sheet"], "Orders"
                )
        data = b"Branch,Revenue,Cost\nNorth,100,25\nSouth,120,45\nSouth,120,45\nX,,"
        doc = self.c.post("/api/analyst/upload", files={"file": ("Test.csv", data)}).json()
        result = self.post("analyst/analyse", token=doc["token"])
        self.assertEqual((result["duplicates"], result["missing"]), (1, 2))
        self.assertIn("225", result["insights"][-1][1])

    def test_procedures(self):
        print("Procedure and absence checks", len(CASES))
        for q, doc, section, words in CASES:
            with self.subTest(question=q):
                r = self.post("documents/ask", question=q)
                if doc:
                    self.assertTrue(r["reference"].startswith(doc))
                    self.assertIn(words.lower(), r["evidence"].lower())
                else:
                    self.assertFalse(r["reference"])
        reply = self.post("documents/ask", question=CASES[0][0], model="Unavailable-model")
        self.assertIn("unavailable", reply["note"])

    def test_document_lifecycle(self):
        for name, data, mime in inputs():
            file = {"file": (name, data, mime)}
            doc = self.c.post("/api/documents/upload", files=file).json()
            self.assertGreater(doc["count"], 0)
            self.assertEqual(self.c.post("/api/documents/upload", files=file).status_code, 400)
            self.assertTrue(self.post("documents/read", uid=doc["uid"])["passages"])
            self.post("documents/read", uid=doc["uid"], remove=True)
        uid = self.c.get("/api/documents").json()["docs"][0]["uid"]
        self.assertEqual(
            self.c.post("/api/documents/read", json={"uid": uid, "remove": True}).status_code, 400
        )

    def test_workflow(self):
        for _, q in assistants.bw.SCENARIOS:
            key = self.post("workflow/start", problem=q)["key"]
            for _ in range(400):
                job = self.post("workflow/progress", key=key)
                if job["done"]:
                    break
                time.sleep(0.1)
            self.assertEqual(job["error"], "")
            self.assertEqual(len(job["events"]), 10)
            self.assertTrue(job["result"]["actions"])
            self.assertIn("<html", self.post("workflow/progress", key=key, action="report")["file"])

    def test_benchmark_no_invented_results(self):
        r = self.post("benchmark", action="create", models=["ChatGPT", "Gemini"], name="QA")
        self.assertEqual((len(r["questions"]), r["summary"], r["entries"]), (20, {}, []))
        self.assertEqual(
            self.c.post(
                "/api/benchmark", json={"action": "save", "model": "ChatGPT", "entry": {"answer": ""}}
            ).status_code,
            400,
        )
        self.assertEqual(self.c.post("/api/benchmark", json={"action": "report"}).status_code, 400)

    def test_insufficient_history(self):
        from unittest.mock import patch
        import engine

        engine.calculate.cache_clear()
        try:
            with patch.object(engine.fc, "fit_company", side_effect=engine.fc.HistoryError("short")):
                result = self.c.get("/api/inventory").json()
                self.assertIn("too short", result["warning"])
                self.assertEqual(len(result["items"]), 20)
                self.assertIsNone(result["quality"])
                self.assertFalse(any("predicted" in v for v in result["items"]))
        finally:
            engine.calculate.cache_clear()

    def test_recoverable_inputs(self):
        p = self.post("analyst/preview", sample="Demand & sales")
        for body in [
            {"field": "unknown", "value": "A"},
            {"field": "product_id", "value": "RM-999"},
            {"date": "date", "start": "2026-09-23", "end": "2026-09-22"},
        ]:
            self.assertEqual(
                self.c.post("/api/analyst/analyse", json={"token": p["token"], **body}).status_code, 400
            )
        self.assertEqual(self.c.post("/api/analyst/report", json={"token": "expired"}).status_code, 400)
        self.assertEqual(self.c.post("/api/workflow/start", json={"problem": " "}).status_code, 400)
        self.assertEqual(self.c.post("/api/documents/ask", json={"question": " "}).status_code, 400)

    def test_invalid(self):
        for path, name, data in [
            ("analyst", "empty.csv", b""),
            ("analyst", "headers.csv", b"A,B"),
            ("analyst", "dup.csv", b"A,A\n1,2"),
            ("analyst", "bad.xlsx", b"not a workbook"),
            ("documents", "file.exe", b"1"),
            ("documents", "bad.pdf", b"x"),
        ]:
            r = self.c.post("/api/" + path + "/upload", files={"file": (name, data)})
            self.assertEqual(r.status_code, 400, (name, r.text[:170]))
            self.assertIn("error", r.json())
        self.assertEqual(self.c.post("/api/analyst/analyse", json={}).status_code, 422)
        self.assertEqual(
            self.c.get("/api/overview", headers={"origin": "https://elsewhere.invalid"}).status_code, 403
        )
        self.assertEqual(self.c.get("/api/documents", headers={"X-Roshan": "no"}).status_code, 403)
        self.assertEqual(self.c.get("/api/health", headers={"host": "outside.invalid"}).status_code, 403)
