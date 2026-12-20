"""Shared, escaped presentation of the workflow results, including printable HTML."""
from html import escape

from business_workflow import DAY, TOPICS, day, money


def metrics(r):
    plans, sales = r.stock.plans, r.sales.totals
    topic = r.task.topics[0]
    emphasis = {
        "risk": ("Shortage risks",str(sum(p.short_on is not None for p in plans))),
        "quality": ("Units on hold",f"{sum(p.item.held for p in plans):,}"),
        "low": ("Incoming units",f"{sum(p.item.incoming for p in plans):,}"),
        "sales": ("Unfilled units",f"{sales.unmet:,}"),
        "excess": ("Above target",str(sum(p.item.excess for p in plans))),
        "inventory": ("Stock value",money(sum(p.item.value_sen for p in plans))),
    }.get(topic,("Order cost now",money(r.stock.due_sen)))
    return [emphasis,("Available units",f"{sum(p.item.available for p in plans):,}"),
            ("30-day forecast",f"{r.stock.predicted:,}"),("Sales revenue",money(sales.revenue))]


def scope(r):
    selected = " · ".join(TOPICS[k][0] for k in r.task.topics)
    periods = list(r.sales.months)
    sales = (f"{r.sales.first:%d %b %Y} – {r.sales.last:%d %b %Y}"
             if len(periods)>2 and r.sales.last.toordinal()-r.sales.first.toordinal()+1 ==
             r.sales.rows//len(r.task.codes) else ", ".join(f"{m:%b %Y}" for m in periods))
    return (f"{selected} · {r.task.scope} · Stock on {day(r.snapshot)} · Sales for {sales}")


def basis(r):
    accuracy = f"{r.stock.accuracy:.1f}%" if r.stock.accuracy is not None else "unavailable"
    return [
        f"{r.sales.rows:,} sales records from daily_demand_sales.csv. Sales figures use the selected months. "
        "Unfilled units equal demand less units sold. Changes describe the records and do not establish a cause.",
        f"Stock, product and supplier data come from inventory.csv, products.csv and suppliers.csv. "
        "Available stock excludes quality holds. Stock value includes held units at current supplier cost.",
        f"The inventory model uses demand through {day(r.history_end)} to forecast "
        f"{day(r.snapshot+DAY)} – {day(r.snapshot+30*DAY)}. Historical accuracy across three 30-day tests for "
        f"this selection was {accuracy} (100% minus weighted absolute percentage error). "
        "A future shortage is a risk, not a certainty.",
        "Request replenishment when available plus incoming stock reaches or falls below the reorder point. "
        "Use the larger of the target shortfall and supplier minimum, rounded up to the order multiple. "
        "Order cost now includes only requests due at the snapshot. Next requests include projected dates. "
        "Confirm delivery dates, prices and approvals before acting. No orders were placed."
    ]


def stock_table(r):
    rows = []
    for p in sorted(r.stock.plans,key=lambda x:(not x.item.reorder, x.request or r.snapshot+31*DAY,x.item.code)):
        i = p.item
        rows.append([i.code,i.name,f"{i.available:,}",f"{i.held:,}",f"{i.incoming:,}",day(i.receipt),
                     f"{sum(p.demand.predicted):,}",day(p.short_on)])
    return (["Product","Name","Available","Held","Incoming","Due","Forecast","Shortage risk"],rows)


def orders_table(r):
    rows = []
    for p in sorted(r.stock.plans,key=lambda x:(x.request or r.snapshot+31*DAY,x.item.code)):
        i = p.item
        rows.append([i.code, i.supplier, f"{i.available+i.incoming:,}", f"{i.threshold:,}", day(p.request),
                     f"{p.quantity:,}", money(p.cost_sen), day(p.arrival)])
    return (["Product","Supplier","Position","Reorder point","Next request","Units","Cost","Est. arrival"],rows)


def sales_table(r, by_product=False):
    values = r.sales.products if by_product else r.sales.months
    rows = [[k if by_product else f"{k:%b %Y}",money(t.revenue),f"{t.sold:,}",
             f"{t.demand:,}",f"{t.unmet:,}", f"{t.fill:.2f}%" if t.fill is not None else "—"]
            for k,t in values.items()]
    return (["Product" if by_product else "Month","Revenue","Sold","Demand","Unfilled","Fill rate"],rows)


def findings(items):
    return "".join(f'<section class="br-action"><b>{escape(i.title)}</b><p>{escape(i.detail)}</p></section>'
                   for i in items)


def sources(r):
    notes = "".join(f'<p class="br-warning">{escape(n)}</p>' for n in r.sources.notes)
    return notes+"".join(f'<section class="br-source"><b>{escape(q.reference)}</b>'
                          f'<p>{escape(q.text)}</p></section>' for q in r.sources.quotes)


def table(data):
    headers, rows = data
    head = "".join(f"<th>{escape(c)}</th>" for c in headers)
    cells = "".join("<tr>"+"".join(f"<td>{escape(c)}</td>" for c in row)+"</tr>" for row in rows)
    return f'<div class="scroll"><table><thead><tr>{head}</tr></thead><tbody>{cells}</tbody></table></div>'


def document(r):
    cards = "".join(f"<div>{escape(k)}<strong>{escape(v)}</strong></div>" for k,v in metrics(r))
    methods = "".join(f"<li>{escape(t)}</li>" for t in basis(r))
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>Roshan | {escape(TOPICS[r.task.topics[0]][0])}</title><style>
*{{box-sizing:border-box}}body{{background:#f6f7fb;color:#192039;font:15px/1.55 "Segoe UI",Arial,sans-serif;margin:0}}
main{{max-width:1150px;margin:24px auto;background:white;padding:4%;border-radius:14px;overflow-wrap:anywhere}}
header{{padding-bottom:14px;border-bottom:3px solid #6648de}}header b,.br-source b{{color:#6141c8}}
h1{{font-size:26px;line-height:1.3;margin:14px 0}}h2{{font-size:19px;margin:28px 0 9px;break-after:avoid}}
.metrics{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:18px}}
.metrics div{{background:#f3f1ff;padding:12px;color:#525c79;border-radius:9px;font-size:13px}}
strong{{display:block;font-size:20px;color:#1a2040}}section{{padding:12px 0;border-bottom:1px solid #e6e9f1;break-inside:avoid}}
p,li{{margin:4px 0;color:#475270}}.br-warning{{color:#964313}}.scroll{{overflow:auto}}
table{{border-collapse:collapse;width:100%;font-size:13px}}th{{background:#f1effc}}
th,td{{padding:8px 6px;border-bottom:1px solid #e6e9f1;text-align:left}}tr{{break-inside:avoid}}
@media(max-width:700px){{.metrics{{grid-template-columns:1fr 1fr}}}}
@media print{{body,main{{margin:0;padding:0;background:white;font-size:10pt}}.scroll{{overflow:visible}}
th,td{{font-size:8pt;padding:4px}}strong{{font-size:12pt}}*{{print-color-adjust:exact}}}}
</style></head><body><main><header><b>Roshan Manufacturing Sdn. Bhd. · Business report</b>
<h1>{escape(r.task.problem)}</h1><p>{escape(scope(r))}</p><p>{escape(r.mode)}</p></header>
<div class="metrics">{cards}</div><h2>Recommendations and findings</h2>{findings(r.actions)}
<h2>Stock and forecast demand</h2>{table(stock_table(r))}
<h2>Next purchase requests</h2>{table(orders_table(r))}
<h2>Sales by month</h2>{table(sales_table(r))}
<h2>Sales by product</h2>{table(sales_table(r,True))}
<h2>Relevant procedures</h2>{sources(r)}
<h2>Agent decisions</h2>{table((["Stage","Method","Priority"],r.decisions))}
<h2>Sources and calculation notes</h2><ul>{methods}</ul></main></body></html>""".encode()
