"""Use only the two genuine texts in a temporary test library. No times or grades are generated."""
import unittest
import tempfile
import json
from pathlib import Path
from html import unescape
import re
from unittest.mock import patch
import server, engine, laboratory, warehouse_review as w
from fastapi.testclient import TestClient


class VerifiedReview(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        fake=patch.object(laboratory,'DB',Path(tmp.name)/'test.sqlite3')
        fake.start()
        self.addCleanup(fake.stop)
        self.api=TestClient(server.app,base_url=f"http://127.0.0.1:{server.PORT}",headers={"X-Roshan":"2"})
        self.addCleanup(self.api.close)
        self.d=self.api.get("/api/benchmark").json()
        self.review=self.d["review"]
        self.answers=self.review["models"]

    def call(self, action, **kw):
        result=self.api.post("/api/benchmark",json=dict(action=action,**kw))
        self.assertEqual(result.status_code,200,result.text[:140])
        return result.json()

    def test_numeric_reference_and_verbatim_evidence(self):
        self.assertEqual(self.d["questions"][0]["prompt"],self.review["prompt"])
        self.assertEqual(len(self.d["questions"]),20)
        self.assertEqual([c["value"] for c in self.review["checks"]],["8,174","0","−424","8,119"])
        self.assertEqual(self.review["percent"],"−424 ÷ 8,598 × 100 = −4.93%")
        self.assertEqual(len(self.review["notes"]),6)
        self.assertEqual([v["length"] for v in self.answers],[690,2828])
        self.assertEqual(self.d["entries"],[])
        for i,m in enumerate(self.answers):
            self.assertEqual(m["matched"],4)
            self.assertIsNone(m["seconds"])
            self.assertIsNone(m["version"])
            for row in self.review["checks"]:self.assertIn(row["quotes"][i],m["answer"])

    def test_manual_lifecycle(self):
        self.call("create",models=list(w.NAMES),name="Warehouse verification")
        for i,m in enumerate(self.answers):
            d=self.call("save",model=m["name"],entry={"answer":m["answer"]})
            self.assertEqual(d["matchesReview"],i==1)
        rows=self.api.get("/api/benchmark").json()
        self.assertTrue(rows["matchesReview"])
        self.assertEqual(rows["shared"],0)
        self.assertFalse(rows["summary"])
        for row in rows["entries"]:
            self.assertIsNone(row["scores"])
            self.assertIsNone(row["entry"]["seconds"])
            self.assertIsNone(row["entry"]["accuracy"])
        self.assertEqual(self.call("report"),self.call("review_report"))
        self.assertFalse(self.call("select",models=["ChatGPT"])["matchesReview"])
        self.assertTrue(self.call("select",models=list(w.NAMES))["matchesReview"])
        self.assertFalse(self.call("remove",model="Google Gemini")["matchesReview"])
        self.assertEqual(self.api.get("/api/benchmark").json()["review"],self.review)

    def test_export_and_originals(self):
        doc=self.call("review_report")["file"]
        self.assertNotIn("<script",doc.lower())
        self.assertEqual([unescape(s) for s in re.findall(r"<pre>(.*?)</pre>",doc,re.S)],
                         [self.review["prompt"],*[m["answer"] for m in self.answers]])
        for row in self.review["notes"]:self.assertIn(row[0],doc)
        self.assertIn("Not measured",doc)
        self.assertIn("Unknown",doc)

    def test_unreviewed_and_private_fields(self):
        m=self.answers[0]
        for item in self.answers:
            self.call("save",model="Gemini" if item!=m else m["name"],entry={"answer":item["answer"]})
        d=self.call("save",model=m["name"],entry={"answer":m["answer"],"notes":"private QA note"})
        self.assertFalse(d["matchesReview"])
        self.assertIn("private QA note",self.call("report")["file"])
        self.assertNotIn("private QA note",self.call("review_report")["file"])
        self.assertEqual(self.api.post("/api/benchmark",json={"action":"save","model":"ChatGPT","entry":{"answer":" "}}).status_code,400)
        self.assertEqual(self.api.post("/api/benchmark",json={"action":"save","model":"ChatGPT","entry":{"answer":m["answer"],"seconds":-1}}).status_code,400)
        self.assertEqual(self.api.post("/api/benchmark",json={"action":"save","model":"ChatGPT","review":{}}).status_code,422)

    def test_reject_changed_source(self):
        raw=json.loads(w.PAIR.read_text("utf8"))
        for field in ["prompt","chatgpt","gemini","other"]:
            with self.assertRaises(ValueError):w.approved(json.dumps({**raw,field:""}))
        with patch.object(w,"reference",side_effect=ValueError("unapproved")):
            d=self.call("read")
            self.assertIsNone(d["review"])
            self.assertEqual(len(d["questions"]),20)
            self.assertEqual(self.api.post("/api/benchmark",json=dict(action="review_report")).status_code,400)

    def test_assistant(self):
        a=self.api.post("/api/ask",json={"question":"Compare AI models"}).json()
        self.assertIn("all four Q01",a["answer"])
        self.assertIn("not measured",a["answer"])
        self.assertIn("inventory.csv",a["source"])
        self.assertIn("20 business questions",a["reason"])
        missing=self.api.post("/api/ask",json={"question":"Can you compare Claude against Gemini on our benchmark?"}).json()
        self.assertIn("no Claude reply",missing["answer"])
