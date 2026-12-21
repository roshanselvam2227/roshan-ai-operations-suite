"""Local document search and bounded workflow execution."""

from paths import PUBLIC
from public_demo import current
import threading
import time
import secrets
import re
import logging
from dataclasses import asdict
from engine import company, LIBRARY, DATA
import knowledge_documents as kd
import knowledge_answers as ka
from knowledge_search import retrieve
import business_workflow as bw
import business_report as br

lock = threading.RLock()
jobs = {}


def library(uid=""):
    docs, errors = kd.read_library(DATA, LIBRARY)
    if uid:
        docs = [d for d in docs if d.uid == uid]
        if not docs:
            raise ValueError("The document is no longer available. Refresh the library.")
    return docs, errors


def documents():
    docs, errors = library()
    return dict(
        docs=[
            dict(
                uid=d.uid,
                name=d.name,
                title=d.title,
                shared=d.shared,
                count=len(d.passages),
                note=d.note,
            )
            for d in docs
        ],
        errors=errors,
    )


def upload(name, data):
    with lock:
        doc = kd.add_document(name, data, library()[0], LIBRARY)
    return dict(name=doc.name, uid=doc.uid, count=len(doc.passages))


def read(uid, remove=False):
    with lock:
        if not uid:
            raise ValueError("Choose a document.")
        doc = library(uid)[0][0]
        if remove:
            kd.remove_document(doc, LIBRARY)
            return documents()
        return asdict(doc)


def answer(question, uid="", model="", search=False):
    docs, errors = library(uid)
    if not question.strip():
        raise ValueError("Type a question first.")
    if search:
        hits = retrieve(docs, question, search=True, limit=12)
        return dict(hits=[dict(reference=h.reference, text=h.passage.text) for h in hits], errors=errors)
    from language import parse
    from reasoning import policy
    parsed=parse(question)
    verified=policy(parsed,docs) if parsed.intent not in ("unsupported","no_action") else None
    if verified:
        return dict(**asdict(verified),errors=errors)
    if parsed.intent=="approval":
        return dict(**asdict(ka.Answer("The selected source does not verify the purchase approval rule. Select the original procurement procedure (PUR-01).")),errors=errors)
    # Never send uploaded text to an optional model. Show only attributed excerpts.
    optional=model if all(d.shared for d in docs) else None
    answer=ka.ask(docs,question,optional or None)
    if not answer.reference and not answer.note:
        answer=ka.Answer(answer.text,note="Try Search text, or ask about a purchase approval, quality hold or late delivery.")
    return dict(**asdict(answer),errors=errors)


def options():
    return dict(roles=bw.ROLES, scenarios=bw.SCENARIOS, models=ka.loaded_models())


def summary(r):
    return dict(
        mode=r.mode,
        scope=br.scope(r),
        basis=br.basis(r),
        metrics=br.metrics(r),
        actions=[asdict(i) for i in r.actions],
        sources=asdict(r.sources),
        decisions=r.decisions,
        findings=[asdict(i) for i in (*r.stock.findings, *r.sales.findings)],
        tables={
            "Stock": br.stock_table(r),
            "Orders": br.orders_table(r),
            "Monthly sales": br.sales_table(r),
            "Product sales": br.sales_table(r, True),
        },
        benefit="Checking open deliveries before ordering can help avoid duplicate purchases and shortages. Confirm the figures and obtain approval before acting."
        if set(r.task.topics) - {"sales"}
        else "Use the recorded differences to focus the sales review. The figures cannot prove what caused the change.",
    )


def start(problem, model=""):
    if not problem.strip():
        raise ValueError("Describe a business problem first.")
    key = secrets.token_hex(16)
    with lock:
        for k, j in list(jobs.items()):
            if j["done"] and time.monotonic() - j["time"] > 1800:
                del jobs[k]
        if sum(not j["done"] for j in jobs.values()) >= 2:
            raise ValueError("Two reviews are already running. Wait for one to finish.")
        if len(jobs) >= 15:
            del jobs[next(k for k, j in jobs.items() if j["done"])]
        job = jobs[key] = dict(
            owner=current.get().owner if PUBLIC else None,
            time=time.monotonic(),
            question=problem,
            states=[["Waiting", d] for _, d, _ in bw.ROLES],
            done=False,
            error="",
            cancel=False,
            events=[],
        )

    def update(n, state, detail):
        with lock:
            if job["cancel"]:
                raise ValueError("Review stopped.")
            job["states"][n] = [state, detail]
            job["events"].append([n, state, detail])

    def run():
        try:
            q = problem
            if re.search(r"inventory costs?|unnecessary (purchases|inventory)", problem.lower()):
                q += " Check excess stock and purchase requests."
            r = bw.run_workflow(company(), q, model=(model or None) if all(d.shared for d in library()[0]) else None, library=LIBRARY, notify=update)
            result = summary(r)
            with lock:
                job.update(result=result, report=r)
        except ValueError as e:
            job["error"] = str(e)
        except Exception:
            logging.exception("Workflow stopped")
            job["error"] = "Check your Shared Data files and try again."
        finally:
            with lock:
                if job["cancel"]:
                    job["error"] = "Review stopped."
                if job["error"]:
                    for i, (s, _) in enumerate(job["states"]):
                        if s in ("Waiting", "Working"):
                            job["states"][i] = ["Stopped", "No result"]
                job["done"] = True

    threading.Thread(target=run, daemon=True).start()
    return dict(key=key)


def progress(key, action="read"):
    with lock:
        j = jobs.get(key)
        if not j or (PUBLIC and j["owner"] != current.get().owner):
            raise ValueError("Review expired. Run the checks again.")
        if action == "cancel" and not j["done"]:
            j["cancel"] = True
        if action == "report":
            if not j["done"] or j["error"]:
                raise ValueError("Finish the review before downloading.")
            html = br.document(j["report"]).decode()
            return dict(file=html.replace("</body>", "<p>" + j["result"]["benefit"] + "</p></body>"))
        return dict(
            states=list(j["states"]),
            events=list(j["events"]),
            done=j["done"],
            error=j["error"],
            question=j["question"],
            result=None if j["error"] else j.get("result"),
        )
