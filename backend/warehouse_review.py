"""Reproducible Q01 review of two specific, user-supplied replies. No model calls or code execution."""
import csv
import hashlib
import json
from html import escape
from pathlib import Path
from decimal import Decimal
from benchmark_questions import QUESTIONS
from engine import DATA

PAIR = Path(__file__).with_name("warehouse_pair.json")
# Only these two texts and this exact question have been reviewed for publication.
PINS = {
    "chatgpt": "1fc94de915602ccf42898285b6d68d32f14a6127ab8e92b0ab68450cc19300dc",
    "gemini": "1c7bed0ccbde011c5147bb498073ad4b29b5902a4575a94d682f57d3e7978b3a",
    "prompt": "1a38054e4e692cd322b912df3dcf80def6a9c90f9a6a15a6cb6925baaef94534",
}
NAMES = ("ChatGPT", "Google Gemini")
METHOD = ("One check for each correct Q01 reference point with supporting evidence. "
          "The four checks count equally. The other five criteria below are a written assessment by the "
          "coding assistant, not user ratings. Character counts include spaces, formatting and line breaks. "
          "No speed points, weighted score or repeat consistency can be reported.")
LIMIT = ("Both replies were supplied manually. Exact versions are unknown and response times were not measured. "
         "Provider settings and tool use were not recorded. This compares two replies to one question only.")
ADVICE = ("For a shift handover, ChatGPT gets to the shipping decision sooner in the text. "
          "For an audit, Gemini documents more assumptions and gives a reproducible calculation. "
          "Confirm allocations before promising all 8,119 pieces. Neither reply establishes an overall winner.")


def approved(raw):
    pair = json.loads(raw)
    if not isinstance(pair,dict) or set(pair)!=set(PINS) or any(
        not isinstance(pair[k],str) or hashlib.sha256(pair[k].encode()).hexdigest()!=v for k,v in PINS.items()
    ):
        raise ValueError("The reviewed text changed. Recheck both replies before publishing.")
    return pair


def reference():
    with (DATA / "inventory.csv").open(encoding="utf-8-sig",newline="") as f:
        rows = list(csv.DictReader(f))
    def total(key):
        return sum(int(r[key]) for r in rows)
    opening, received, shipped, counted, held, available = map(total,(
        "nov_30_closing_units","dec_receipts_units","dec_sales_units","on_hand_units",
        "quality_hold_units","available_units"))
    if (len(rows)!=20 or {r["as_of_date"] for r in rows}!={"2026-12-20"} or
        (opening,received,shipped,counted,held)!=(8598,16415,16839,8174,55)):
        raise ValueError("The current inventory no longer matches the reviewed Q01 snapshot.")
    change = received-shipped
    closing = opening+change
    variance = counted-closing
    free = counted-held
    if variance or free!=available:
        raise ValueError("The stock count or available balance needs review.")
    percent = Decimal(change)*100/opening
    return [
        ("Expected closing", f"{opening:,} + {received:,} − {shipped:,}", closing,
         f"{opening:,} + {received:,} − {shipped:,} = {closing:,} pieces.", f"Expected closing: {closing}"),
        ("Count variance", f"{counted:,} − {closing:,}", variance,
         f"Discrepancy: {variance} pieces.", f"Variance: {variance}"),
        ("Net change", f"{received:,} − {shipped:,}", change,
         f"{received:,} − {shipped:,} = −{abs(change):,} pieces.", f"Net change: {change} ({percent:.2f}%)"),
        ("Available to ship", f"{counted:,} − {held:,}", free,
         f"{counted:,} − {held:,} = {free:,} pieces.", f"Shippable (available to ship): {free}"),
    ], f"{change:,} ÷ {opening:,} × 100 = {percent:.2f}%".replace("-", "−")


def review():
    pair = approved(PAIR.read_bytes())
    if pair["prompt"]!=QUESTIONS[0].prompt:
        raise ValueError("The question has changed since this review.")
    bodies = [pair["chatgpt"],pair["gemini"]]
    ref, pct = reference()
    checks = []
    for title, formula, value, a, b in ref:
        if a not in bodies[0] or b not in bodies[1]:
            raise ValueError("Evidence does not match the reference. Review Q01 again.")
        checks.append(dict(title=title,formula=formula,value=f"{value:,}".replace("-","−"),quotes=[a,b]))
    models = [dict(name=name,answer=body,length=len(body),matched=len(checks),
                   method="Manual response from "+("Gemini" if i else "ChatGPT"),
                   version=None,seconds=None)
              for i,(name,body) in enumerate(zip(NAMES,bodies))]
    notes = [
        ["Numerical accuracy","All four figures match. The percentage was optional.",
         "All four match. The extra −4.93% and rounded −4.9% are consistent."],
        ["Completeness","Covers reconciliation, net change, holds and unknown value and release date. No product-level caveat.",
         "Covers all requested items plus allocations, cut-off timing and possible offsetting errors by product."],
        ["Clarity","The numbered steps separate the warehouse count from what can ship. The variance is stated without a separate subtraction.",
         "The table makes the count easy to trace. Opening with code delays the business answer."],
        ["Business usefulness","A supervisor can see the dispatch limit quickly. Other restrictions are mentioned only in general terms.",
         "Names open orders and damage as checks before dispatch. The detail suits an audit."],
        ["Conciseness",f"{len(bodies[0]):,} characters. A short sequence with little repetition.",
         f"{len(bodies[1]):,} characters. Code, output, table and prose repeat the same arithmetic."],
        ["Instruction following","Uses the supplied figures, shows the main calculations and states unknowns concisely.",
         "Uses the supplied figures and explains limitations. Extra code and repetition weaken compliance with the request for brevity."],
    ]
    return dict(code="Q01",title=QUESTIONS[0].title,prompt=pair["prompt"],source=QUESTIONS[0].source,
                checks=checks,percent=pct,models=models,notes=notes,method=METHOD,limit=LIMIT,advice=ADVICE)


def exact_run(study,run,rows):
    """Never attach this evaluation to a changed answer, other run content or personal notes."""
    import model_benchmark as bm
    if not study or run.repeated or len(run.models)!=2:
        return False
    names = {"Gemini":"Google Gemini"}
    normalized = {(names.get(m,m),n):v for (m,n),v in rows.items()}
    return normalized=={(m["name"],1):bm.Entry(m["answer"]) for m in study["models"]}


def report(study):
    if not study:
        raise ValueError("This review cannot be verified against the current sample.")
    def table(header,rows):
        def cells(tag,values):
            return "<tr>"+"".join(f"<{tag}>{escape(str(v))}</{tag}>" for v in values)+"</tr>"
        return ('<div><table><thead>'+cells("th",header)+'</thead><tbody>'+
                ''.join(cells("td",row) for row in rows)+'</tbody></table></div>')
    document = ["""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Q01 · Roshan AI · Warehouse reconciliation</title><style>
body{color:#182940;background:#f7f9fe;font:16px/1.55 system-ui;margin:auto;max-width:960px;padding:4vw}
h1,h2{line-height:1.2;letter-spacing:-.025em}h2{margin-top:1.8em}b{color:#0755b0}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;background:white;border-radius:15px;padding:1.25em}
div{overflow:auto}table{background:white;border-collapse:collapse;width:100%}th,td{padding:.85em;text-align:left;border:1px solid #dfe7f3;vertical-align:top}th{background:#e7effe}
@media print{tr,h2{break-inside:avoid}div{overflow:visible}table{font-size:11pt}}
</style><body><b>ROSHAN AI · MANUAL COMPARISON · Q01</b><h1>Warehouse reconciliation</h1>""",
        "<p>"+escape(study["advice"])+"</p><p>"+escape(study["limit"])+"</p>",
        "<h2>Original prompt</h2><pre>"+escape(study["prompt"])+"</pre>",
        "<h2>Reference checks · pieces</h2><p>"+escape(study["method"])+"</p>",
        table(["Model","Matched","Version","Time","Collection"],
              [[m["name"],f'{m["matched"]} / {len(study["checks"])}',"Unknown","Not measured",m["method"]] for m in study["models"]]),
        table(["Check","Reference",*NAMES],[[r["title"],r["formula"]+" = "+r["value"],*r["quotes"]] for r in study["checks"]]),
        "<p>Optional change · "+escape(study["percent"])+" (no extra credit). No monetary amount is computable.</p>",
        "<p>"+escape(study["source"])+"</p><h2>Assessment</h2>",table(["Criterion",*NAMES],study["notes"])]
    for model in study["models"]:
        document.append("<h2>"+escape(model["name"])+" · original response</h2><pre>"+escape(model["answer"])+"</pre>")
    return "".join(document)+"</body></html>"
