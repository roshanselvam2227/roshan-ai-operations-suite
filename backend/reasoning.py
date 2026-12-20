"""Evidence-bound interpretation of sales rows and approved shared procedures."""
from collections import defaultdict
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
import re
import language as lang

def day(d):
    if not d:return "date unconfirmed"
    if isinstance(d,str):d=date.fromisoformat(d)
    return f"{d.day} {d:%b %Y}"

def money(sen):
    return f"RM {Decimal(int(sen))/100:,.2f}"

def pretty(period):
    if len(period)==10:return day(period)
    if len(period)==7:return date.fromisoformat(period+"-01").strftime("%B %Y")
    return period

def result(intent,answer,reason="",facts=(),source="",action="",href="",limit="",*,state="answer",chart=(),suggest=(),**ctx):
    return dict(intent=intent,answer=answer,reason=reason,facts=list(facts),source=source,action=action,
                href=href,limit=limit,state=state,chart=list(chart),suggest=list(suggest),context=dict(intent=intent,**ctx))

def clarify(text, suggestions=(),state="clarify",href=""):
    return result(state,text,action="Try another question",href=href,state=state,suggest=suggestions)

SALES_QUESTIONS=["What was total revenue in October?","How many units sold in July?","Compare October and November sales"]
NAMES={"revenue":"Revenue","units":"Units sold","demand":"Demand","unmet":"Unfilled demand","fill":"Fill rate"}

def sales(x,records,source="daily_demand_sales.csv",symbol="RM",label=None):
    if x.error:return clarify(x.error,SALES_QUESTIONS)
    q=x.text
    if lang.has(q,"how many different|distinct|unique|per day|median|average|mean|profit|discount|customer|region|state|city|category|online|retail|wholesale|department|where|except|excluding|channel|quarter|last year|last week|weekend|weekday|this week|ytd") or re.search(r"[/<>=]",x.raw) and not re.search(r"\d{4}/\d",x.raw):
        return clarify("I can total or compare one sales measure by product or calendar period. Use Data for custom filters.",SALES_QUESTIONS,href="analyst/sample0")
    rows=[r for r in records if not x.code or r.product==x.code]
    if not rows:return clarify("That product is outside the selected rows.",SALES_QUESTIONS,"unavailable")
    periods=x.periods
    dates=sorted(set(r.day.isoformat() for r in rows))
    months=sorted(set(d[:7] for d in dates))
    metric=x.metric or "revenue"
    unit=label or NAMES[metric]
    change=x.change or len(periods)==2
    if change:
        if not periods:periods=[months[-1]]
        if len(periods)==1:
            if len(periods[0])!=7:return clarify("Which two months should I compare?",SALES_QUESTIONS)
            periods=[lang.prior(periods[0]),periods[0]]
        periods=sorted(periods)
        if len(periods[0])!=len(periods[1]):return clarify("Use two months or two exact dates for a like-for-like comparison.")
    def amount(group):
        if metric=="fill":
            n=sum(r.demand for r in group)
            return 100*sum(r.sold for r in group)/n if n else None
        return sum((r.demand-r.sold if metric=="unmet" and not hasattr(r,"unmet") else getattr(r,{"units":"sold","revenue":"revenue","unmet":"unmet","demand":"demand"}[metric])) for r in group)
    def fmt(v):
        if v is None:return "undefined"
        if metric=="revenue":return f"{symbol} {Decimal(int(v))/100:,.2f}".strip()
        if metric=="fill":return f"{v:,.2f}%"
        return f"{v:,} units"
    grouped=defaultdict(list)
    missing=set(periods)
    for r in rows:
        iso=r.day.isoformat()
        period=next((p for p in periods if iso.startswith(p)),None)
        if periods and not period:continue
        missing.discard(period)
        key=period if change else r.product if x.product_group and not x.code and (x.rank or lang.has(q,"by product|by item")) else iso[:7] if len(periods)!=1 or len(periods[0])==4 else period
        grouped[key].append(r)
    if missing:
        return clarify(f"No selected records for {', '.join(pretty(m) for m in sorted(missing))}. Available dates run from {day(dates[0])} to {day(dates[-1])}.",SALES_QUESTIONS,"unavailable")
    values={key:amount(grouped[key]) for key in sorted(grouped)}
    if not values or None in values.values():return clarify("There is no demand base for that calculation.",state="unavailable")
    title=lambda key:pretty(key) if re.fullmatch(r"\d{4}-\d\d(?:-\d\d)?",key) else key
    scope=f" for {x.code}" if x.code else ""
    computed=x.code
    period=periods[-1] if periods else ""
    note="I interpreted sales as revenue before costs. Profit needs cost and expense records." if metric=="revenue" and lang.has(q,"make|made|income|money|earn|earned|sales") else ""
    if x.explain:note+=" These figures show the change. They cannot establish its cause."
    if change:
        old,new=periods
        prev,now=values[old],values[new]
        diff=now-prev
        direction="rose" if diff>0 else "fell" if diff<0 else "stayed flat"
        pct=f"{abs(diff)/abs(prev)*100:.2f}%" if prev else "percentage unavailable from a zero base"
        delta=fmt(abs(diff)) if metric!="fill" else f"{abs(diff):.2f} percentage points"
        answer=f"{unit}{scope} {direction} by {delta} ({pct}) from {title(old)} to {title(new)}." if diff else f"{unit}{scope} stayed flat at {fmt(now)} from {title(old)} to {title(new)}."
        reason=f"{title(old)} {fmt(prev)} → {title(new)} {fmt(now)}. The earlier period is the baseline."
    elif x.rank:
        fn=max if x.rank=="highest" else min
        v=fn(values.values())
        winners=[k for k in values if values[k]==v]
        answer=f"{', '.join(map(title,winners))} had the {x.rank} {unit.lower()}{scope} at {fmt(v)}."
        if winners[0].startswith("RM-"):
            computed=winners[0] if len(winners)==1 else ""
            if metric=="units" and len(winners)==1:answer=f"{computed} sold the most units ({v:,})" + "." if x.rank=="highest" else answer
        else:period=winners[0]
        reason=f"Compared {len(values)} groups in the selected records."
    else:
        selected=[r for g in grouped.values() for r in g]
        when=title(period) if period else f"{day(dates[0])} – {day(dates[-1])}"
        answer=f"{unit}{scope} · {when} · {fmt(amount(selected))}."
        reason=f"Based on {len(selected):,} selected sales records."
    chart=[dict(label=title(k),value=round(v/100,2) if metric=="revenue" else v,display=fmt(v)) for k,v in values.items()]
    return result("sales",answer,reason,[(r["label"],r["display"]) for r in chart],source,
                  "Explore the sales table","analyst/"+(x.code or "sample0"),note.strip(),chart=chart if 1<len(chart)<=12 else [],
                  metric=metric,period=period,compared=change,code=computed,suggest=["Which product sold the most?","Show revenue by month"])

def selected_sales(a,question,ctx=None):
    """Only use rows in the active analysis. Fall back to the ordinary table grammar for other schemas."""
    from engine import company
    if not a.dates:return None
    dates=next(iter(a.dates.values()))
    months=sorted({d.strftime("%Y-%m") for d in dates.dropna()})
    if not months:return None
    is_sample=a.sample=="Demand & sales"
    x=lang.parse(question,company().inventory if is_sample else (),months,ctx)
    if x.error and is_sample:return clarify(x.error,SALES_QUESTIONS)
    if x.intent=="profit" and is_sample:return clarify("Sales revenue is recorded here. Profit needs costs and expenses.",SALES_QUESTIONS)
    if x.intent!="sales" or lang.has(x.text,"mean|median|average|where|unusual|duplicate|missing|histogram|row|column|by category|standard deviation"):return None
    if x.error:return clarify(x.error)
    if not is_sample and x.code:return None
    if not is_sample and (x.product_group or lang.has(x.text,"product|item|sku|by (?!month)")):return None
    if not is_sample and len(a.dates)!=1:return None
    aliases={"revenue":["sales_revenue_myr","revenue","sales","revenue_myr"],"units":["sales_units","units_sold","units sold","quantity_sold"],"unmet":["unmet_demand_units"],"demand":["demand_units"],"fill":["sales_units"]}
    columns=[c for c in a.numbers if str(c).casefold() in aliases[x.metric]]
    if len(columns)!=1 or (x.metric=="fill" and not is_sample):return None
    col=columns[0]
    symbol="RM" if is_sample else str(a.currency.get(col) or "").strip()
    if dates.isna().any() or a.numbers[col].isna().any():return clarify("Some dates or amounts are missing. Review flagged rows before comparing periods.")
    rows=[]
    for idx,dt in dates.items():
        v=Decimal(str(a.numbers.at[idx,col]))
        if not v.is_finite() or (x.metric!="revenue" and v!=int(v)):return None
        if is_sample:
            code=a.raw.at[idx,'product_id']
            demand=int(a.numbers.at[idx,"demand_units"])
        else:code,demand="",0
        rows.append(SimpleNamespace(day=dt.date(),product=code,revenue=int(round(v*100)),sold=int(v),
                                    unmet=int(v),demand=demand if is_sample else int(v)))
    return sales(x,rows,"Selected table",symbol,label=None if is_sample else str(col))

def policy(x,docs):
    """Policy authority is restricted to the three shared originals, never an upload."""
    from knowledge_answers import Answer
    q=x.text
    if x.error:return Answer(x.error) if x.intent=="approval" else None
    def paragraph(name,phrase):
        for d in docs:
            if d.shared and d.name==name+"_procedure.docx":
                for p in d.passages:
                    if phrase.lower() in p.text.lower():
                        return p.text,f"{d.name} · {p.heading} · {p.location}"
        return "",""
    def quote(name,phrase,lead=""):
        text,ref=paragraph(name,phrase)
        if not text:return None
        return Answer(lead or text,ref,text)
    if x.intent=="approval":
        text,ref=paragraph("procurement","approves every order")
        rule=re.search(r"The ([\w ]+) approves every order\.\s*Orders above RM\s*([\d,.]+) also need the ([\w ]+)[’']s approval",text)
        if not rule:return None
        primary,threshold,extra=rule.groups()
        limit=Decimal(threshold.replace(",",""))
        value=x.amount
        if value is None or (x.relation=="above" and value<limit) or (x.relation=="below" and value>limit):
            msg=f"The {primary} approves every order. Above RM {limit:,.2f}, the {extra} must also approve."
        else:
            both=value>limit or (value==limit and x.relation=="above")
            amount=f"orders {x.relation+' ' if x.relation else 'of '}RM {value:,.2f}"
            msg=(f"For {amount}, both the {primary} and the {extra} must approve." if both else f"For {amount}, the {primary} alone is required.")
            msg+=f" The second approval applies only above RM {limit:,.2f}."
        return Answer(msg,ref,text,"Policy lookup · threshold calculation")
    if lang.has(q,"hold|held|quarantine|rejected"):
        if lang.has(q,"clear|release|lift|authorise|authorize|approve|remove|unblock"):
            return quote("quality","can clear a hold")
        if lang.has(q,"ship|dispatch|sell|available|pick") and not lang.has(q,"how many"):
            return quote("inventory","Separate held stock","No. Held pieces count as physical stock but cannot ship until cleared.")
    if lang.has(q,"adjustment|adjustments|adjust") and lang.has(q,"approve|approval|approves|authorise|sign off"):
        return quote("inventory","must approve any adjustment")
    if lang.has(q,"late|delayed|overdue") and lang.has(q,"delivery|shipment|order|supplier") and not lang.has(q,"penalty|fee|fine|charge"):
        return quote("procurement","delivery will be late")
    if lang.has(q,"inspect|inspection|sample") and lang.has(q,"how many|sample size|sample quantity") and lang.has(q,"lot|sample|piece"):
        return quote("quality","Select samples")
    return None
