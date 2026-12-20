"""Standalone printable HTML reports. Dynamic fields are escaped text."""
from html import escape

from analyst_data import breakdowns, default_group, grouped, insights, kpis, label, quantity, statistics


def mode(a):
    return "mean" if a.sample in {"Suppliers","Products"} else "sum"


def method(a):
    scope = (" Sales records are compared with the same product's history. Only positive "
             "receipts and unmet demand are compared for those two fields. Routine discounts "
             "can also cause a price to be flagged." if a.sample=="Demand & sales" else "")
    return ("An Isolation Forest checks numeric columns with at least 8 valid values and some variation. "
            "A value must also be more than 1.5 times the interquartile range outside the middle "
            "half of the observations. A flag calls for review and does not establish an error."+scope)


def table(headers, records):
    def cell(x):
        return escape(str(x))
    head = "".join(f"<th>{cell(v)}</th>" for v in headers)
    rows = "".join("<tr>"+"".join(f"<td>{cell(v)}</td>" for v in row)+"</tr>" for row in records)
    return f'<div class="scroll"><table><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>'


def report(a, source):
    title = escape(source)
    metrics = "".join(f"<div><small>{escape(k)}</small><b>{escape(v)}</b></div>" for k,v in kpis(a))
    notes = "".join(f"<li><b>{escape(k)}</b> &nbsp; {escape(v)}</li>" for k,v in insights(a))
    dimension = default_group(a)
    metric = a.metric
    agg = mode(a) if metric else "sum"
    groups = grouped(a,metric,dimension,agg)
    heading = ("Record count" if not metric else ("Average " if agg=="mean" else "Total ")+label(metric))
    heading += " by "+breakdowns(a)[dimension]
    if len(groups)>12:
        groups = groups.nlargest(12)
        heading += " (top 12)"
    ceiling = max(groups.abs().max(),1) if len(groups) else 1
    bars = "".join(
        f'<div class="group"><span>{escape(str(k))}</span><div class="track">'
        f'<div style="width:{abs(v)/ceiling*100:.2f}%;background:{"#7054ed" if v>=0 else "#bf4554"}"></div>'
        f'</div><b>{escape(a.fmt(metric,v))}</b></div>' for k,v in groups.items())
    numeric = statistics(a)
    stat_table = table(numeric.columns,numeric.values) if not numeric.empty else "<p>No numeric measures detected.</p>"
    profile = table(["Field","Missing","Distinct","Unreadable","Values flagged"],
                    [(c,a.missing[c],a.raw[c].nunique(),a.invalid.get(c,0),int((a.flags.Column==c).sum())) for c in a.raw])
    flag_table = table(a.flags.columns, a.flags.head(50).values) if len(a.flags) else ""
    duplicates = ", ".join(str(r) for r in a.raw.index[a.duplicates][:50]) or "None"
    overview = ("Metric cards use "+escape(label(metric))+"." if not a.sample and metric else "")
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Business report | {title}</title>
<style>
*{{box-sizing:border-box}}body{{font:15px/1.5 "Segoe UI",sans-serif;color:#202742;background:#f5f6fb;margin:0}}
main{{margin:28px auto;max-width:1080px;background:white;padding:4%;border-radius:18px}}
header{{border-bottom:3px solid #674de8;padding-bottom:14px}}header b{{color:#6448d7}}
h1{{font-size:31px;margin:8px 0}}h2{{font-size:19px;line-height:1.3;margin:27px 0 12px;break-after:avoid}}
p,small{{color:#535e76}}.numbers{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:24px}}
.numbers div{{background:#f4f3fc;padding:15px;border-radius:10px}}.numbers b{{display:block;font-size:20px}}
li{{margin:10px 0}}.group{{display:grid;grid-template-columns:25% 1fr 23%;align-items:center;gap:8px;padding:4px 0;break-inside:avoid}}
.group b{{text-align:right}}.track{{background:#efeff9;height:12px}}.track div{{height:100%}}
table{{border-collapse:collapse;width:100%;font-size:13px}}th,td{{padding:9px 8px;text-align:right;border-bottom:1px solid #e6e8f1}}
th{{background:#eeeefa}}th:first-child,td:first-child{{text-align:left}}tr{{break-inside:avoid}}
.scroll{{overflow:auto}}span,b,h1,td,p{{overflow-wrap:anywhere}}
footer{{margin-top:26px;padding-top:14px;border-top:1px solid #ddd;color:#626983}}
@media(max-width:720px){{.numbers{{grid-template-columns:1fr 1fr}}}}
@media print{{body,main{{background:white;margin:0;padding:0;font-size:11pt}}*{{print-color-adjust:exact}}th,td{{font-size:9pt;padding:4px}}.scroll{{overflow:visible}}.numbers b{{font-size:13pt}}}}
</style></head>
<body><main><header><b>Roshan AI Operations Suite</b><h1>Business report</h1>
{title} &nbsp; · &nbsp; {len(a.raw):,} records &nbsp; · &nbsp; {len(a.raw.columns):,} columns</header>
<div class="numbers">{metrics}</div><p>{overview}</p>
<h2>Key findings</h2><ul>{notes}</ul>
<h2>{escape(heading)}</h2>{bars}
<p>Groups omit missing categories or measures. Bar lengths show absolute magnitude. Negative amounts appear in red.</p>
<h2>Numeric summary</h2>{stat_table}
<p>Totals, averages and medians use numeric entries only. Adding unit prices or rates rarely gives a useful business total.</p>
<h2>Data checks</h2><p>{quantity(a.missing.sum(),'missing cell')} &nbsp; · &nbsp; {quantity(a.duplicates.sum(),'duplicate row')} &nbsp; · &nbsp;
{quantity(len(a.flags),'unusual value')} in {quantity(a.flags.Record.nunique(),'record')}</p>
{profile}
<p>Records are numbered from 1 after the header. Duplicate records after the first occurrence (up to 50) include {duplicates}.
Calculations retain duplicate rows. Missing includes blanks, N/A, #N/A, null and NaN. Unreadable counts exclude blank entries.</p>
<h2>Unusual values</h2><p>{escape(method(a))} {len(a.tested)} columns scanned.
{f"Showing the {min(50,len(a.flags))} highest anomaly scores. See Data checks for all flags." if len(a.flags) else ""}</p>
{flag_table}<footer>Calculated locally from the selected dataset. This report covers the full table or selected worksheet.</footer>
</main></body></html>""".encode("utf-8")
