"""A self-contained printable comparison. Treat all pasted responses as untrusted text."""
from datetime import datetime
from html import escape

from benchmark_questions import QUESTIONS, VERSION
from model_benchmark import FORMULA, GUIDE, LEVELS, SPEED_RULE, WEIGHTS, consistency_rule

HEADER = ("Model","Overall /100","Accuracy /4","Clarity /4","Consistency /4",
          "Usefulness /4","Speed /4","Median time (s)")


def summary_rows(summary):
    for model,s in summary.items():
        yield (model,*(f"{s[k]:.2f}" for k in ("Overall",*WEIGHTS,"Seconds")))


def category_rows(results):
    for category, values in results.categories.items():
        count = sum(q.category==category for q in results.shared)
        if values:
            yield (category,count,*(f"{values[m]['Overall']:.2f}" for m in results.run.models))


def marking_rows():
    for metric,scale in LEVELS.items():
        yield (f"{metric} · {WEIGHTS[metric]}%",*scale)
    yield ("Speed · 10%","Over 40 s","Over 20 to 40 s","Over 10 to 20 s","Over 5 to 10 s","Up to 5 s")


def table(head, rows):
    names = "".join(f"<th>{escape(str(k))}</th>" for k in head)
    body = "".join("<tr>"+"".join(f"<td>{escape(str(x))}</td>" for x in row)+"</tr>" for row in rows)
    return f'<div class="scroll"><table><thead><tr>{names}</tr></thead><tbody>{body}</tbody></table></div>'


def key_html(q):
    items = "".join(f"<li>{escape(p)}</li>" for p in q.points)
    return f'<ol>{items}</ol><small>Source · {escape(q.source)}</small>'


def record_html(result, q, model):
    entry = result.rows[model,q.number]
    score = result.complete.get((model,q.number))
    label = ("Draft · excluded" if score is None else
             f"{score['Overall']:.2f}/100 · "+("Included" if q in result.shared else "Awaiting other models"))
    def seconds(x):
        return f"{x:.2f} s" if x is not None else "Time missing"
    items = [f'<h4>{escape(model)} · {label}</h4>',f"<small>First answer · {seconds(entry.seconds)}</small>",
             "<pre>"+escape(entry.answer)+"</pre>"]
    if result.run.repeated:
        items.append(f"<small>Repeat · {seconds(entry.repeat_seconds)}</small><pre>{escape(entry.repeat) or 'Missing'}</pre>")
    marks = dict(zip(LEVELS,entry.ratings))
    if score:
        marks["Speed"] = score["Speed"]
    items.append("<p>"+" · ".join(f"{k} {v}/4" if v is not None else f"{k} unrated" for k,v in marks.items())+"</p>")
    if entry.notes:
        items.append("<pre>Notes · "+escape(entry.notes)+"</pre>")
    return "".join(items)


def report(result):
    if not result.rows:
        raise ValueError("Save a response first.")
    run = result.run
    title = escape(run.name)
    description = "Two responses per question" if run.repeated else "One response per question"
    body = [f'<header><b>Roshan AI Operations Suite · {VERSION}</b><h1>{title}</h1>',
            f'<div>Manual model benchmark · {description} · {datetime.now():%d %b %Y}</div></header>',
            f"<h2>{len(result.shared)} of {len(QUESTIONS)} questions completed by all selected models</h2>",
            "<p>Responses, timings and quality ratings were entered manually. Drafts and unmatched answers are excluded from comparisons.</p>",
            table(("Model","Scored","Drafts","Unanswered"),result.coverage())]
    if result.summary:
        body.append("<h2>Results on shared questions</h2>")
        body.append("<p>"+", ".join(q.code for q in result.shared)+"</p>")
        for model,s in result.summary.items():
            body.append(f'<div class="bar"><span>{escape(model)}</span><div><i style="width:{s["Overall"]:.3f}%"></i></div>'
                        f'<strong>{s["Overall"]:.2f}</strong></div>')
        body.extend((table(HEADER,summary_rows(result.summary)), "<h2>Category scores out of 100</h2>",
                     table(("Category","Questions",*run.models), category_rows(result))))
    body.extend(("<h2>Recommendations</h2><ul>",
                 "".join("<li>"+escape(v)+"</li>" for v in result.recommendations()),"</ul>",
                 "<h2>How the scores work</h2>",table(("Criterion","0","1","2","3","4"),marking_rows()),
                 f"<p>{FORMULA}</p><p>{SPEED_RULE}</p><p>{consistency_rule(run.repeated)}</p>",
                 "<h2>Responses and reference answers</h2>"))
    for q in QUESTIONS:
        models = [m for m in run.models if (m,q.number) in result.rows]
        if not models:
            continue
        body.append(f"<section><h3>{q.code} · {q.category} · {escape(q.title)}</h3><pre>{escape(q.prompt)}</pre>"
                    f"<b>Reference answer</b>{key_html(q)}")
        body.extend(record_html(result,q,m) for m in models)
        body.append("</section>")
    return ("""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>Roshan · Manual AI model benchmark</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f7fb;color:#19213a;font:15px/1.55 'Segoe UI',Arial,sans-serif}
main{max-width:1140px;margin:25px auto;padding:4%;background:white;border-radius:16px;overflow-wrap:anywhere}
header{padding-bottom:18px;border-bottom:3px solid #694de7}header b,h3,h4{color:#6547d5}
h1,h2,h3,h4{line-height:1.3;break-after:avoid}h1{margin:10px 0}h2{font-size:20px;margin:26px 0 12px}
p,li,small{color:#4c5871}li{margin-bottom:5px}section{border-top:1px solid #dddfea;margin-top:20px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;border-radius:8px;background:#f6f7fb;font:inherit}
.bar{display:grid;grid-template-columns:22% 1fr 74px;gap:12px;align-items:center;margin:12px 0}
.bar div{background:#f0effa;border-radius:4px}.bar i{height:16px;border-radius:4px;display:block;background:#6a4de7}
.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-size:13px}tr,.bar{break-inside:avoid}
th,td{padding:9px 8px;text-align:left;border-bottom:1px solid #e4e8f3}th{background:#f1effd;color:#493d84}
@media print{body,main{background:white;padding:0;margin:0;font-size:10pt}*{print-color-adjust:exact}
th,td{font-size:8pt;padding:4px}.scroll{overflow:visible}}
</style></head><body><main>"""+"".join(body)+"</main></body></html>").encode("utf-8")


def manual_guide():
    lines = ["# Roshan AI model benchmarking", "", f"{VERSION} · Manual test kit · 20 questions", "",
             "Copy one prompt at a time from the [prompt pack](Prompts.txt) into a fresh chat. "
             "The cases use fictional company data and clearly stated exercise assumptions. Keep the reference answers below private.",
             "", "## Fair testing", "", *[f"{i}. {s}" for i,s in enumerate(GUIDE,1)],"",
             "## Scoring", "",FORMULA,"",SPEED_RULE,"","### Single response","",consistency_rule(False),"",
             "### Two responses","",consistency_rule(True),"",
             "| Criterion | 0 | 1 | 2 | 3 | 4 |","|---|---|---|---|---|---|",
             *["| "+" | ".join(row)+" |" for row in marking_rows()], "", "## Reference answers", ""]
    for q in QUESTIONS:
        lines += [f"### {q.code} · {q.category} · {q.title}","", q.case,"",
                  *[f"- {p}" for p in q.points],"",f"Source · {q.source}",""]
    return "\n".join(lines)
