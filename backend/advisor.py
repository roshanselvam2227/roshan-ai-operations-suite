"""Cross-tool answers and priorities. All company facts come from verified local services."""
from datetime import date
import re
import engine, assistants, laboratory
from language import parse, has, iso_month
from reasoning import result, clarify, sales, day, money, pretty, policy, SALES_QUESTIONS
from types import SimpleNamespace

SUGGEST=["Which product needs attention?","Did sales go up or down in November?","Who approves an RM 6,000 purchase?"]
TERMS={
    "safety stock":"Extra units kept in case demand rises or a delivery is late.",
    "reorder point":"Consider buying when available units plus confirmed orders fall to this level or below.",
    "quality hold":"Stock counted in the warehouse but blocked from shipping until the Quality Supervisor clears it.",
    "demand forecast":"An estimate of future customer demand from past orders. Actual demand may differ.",
    "available stock":"What can ship now. Subtract held goods from the physical count. Leave out deliveries that have yet to arrive.",
    "shortage risk":"Demand may exceed shippable units before the next purchase can arrive.",
}
def verified():
    return [d for d in assistants.library()[0] if d.shared]

def costs(rows):
    return sum(p["quantity"]*p["cost_sen"] for p in rows)

def first(rows):
    return min(rows,key=lambda p:(not p.get("overdue",False),not bool(p.get("risk")),not p["low"],not p["due"],p["available"]/max(1,p["safety"]),p["code"]))

def purchase(p,stamp,topic="buy"):
    code=p["code"]
    position=p["available"]+p["incoming"]
    amount=p["quantity"]*p["cost_sen"]
    when=day(p.get("request")) if p.get("request") else ""
    source="inventory.csv · suppliers.csv · daily_demand_sales.csv · "+day(stamp)
    answer=(f"Review a request for {p['quantity']:,} units of {code} now ({money(amount)})." if p["due"] else
            f"No immediate purchase request for {code}."+(f" Next projected request on {when}." if when else ""))
    reason=(f"{p['available']:,} available + {p['incoming']:,} incoming = {position:,}. "
            f"That is {'at or below' if position<=p['threshold'] else 'above'} the reorder point of {p['threshold']:,}.")
    if p["low"]:reason+=f" Available stock alone is below the safety level of {p['safety']:,}. Alert the buyer."
    if p.get("overdue"):reason+=" Delivery overdue. Confirm the date before relying on it."
    if p.get("risk"):reason+=f" Projected shortage on {day(p['risk'])} before the expected receipt. Ask about earlier supply."
    facts=[("Product",p["name"]),("Physical count",f"{p['on_hand']:,}"),("On hold",f"{p['held']:,} · blocked"),("Available to ship",f"{p['available']:,}"),("Incoming",f"{p['incoming']:,}"+(" due "+day(p["receipt"]) if p["incoming"] else "")),("Supplier",p["supplier"])]
    if "forecast" in p:facts.append(("Next 30 days",f"{p['forecast']:,} units forecast"))
    if p["quantity"]:
        facts.extend([("Suggested request",f"{p['quantity']:,} units · {money(amount)}"),("If approved",day(p.get("arrival")))])
        rule=policy(parse("Who approves a purchase order of "+money(amount)+"?"),verified())
        if rule and rule.reference:
            facts.append(("Approval",rule.text))
            source+=" · "+rule.reference
    quality=policy(parse("Who can clear a quality hold?"),verified())
    if p["held"]:
        if quality and quality.reference:
            facts.append(("Release",quality.text))
            source+=" · "+quality.reference
    if topic=="attention":
        answer=f"Check {code} · {p['name']} first. "+(f"Possible shortage on {day(p['risk'])}. Confirm the delivery date with the supplier." if p.get("risk") else answer)
    return result(topic,answer,reason,facts,source+" · INV-01 daily stock review","Open stock plan","inventory/"+code,
        "Only available units can ship. Check receipts before buying. Dates assume forecast demand and on-time supply. Human approval is required." if "forecast" in p else "Forecast unavailable. Review manually.",
        code=code,suggest=["Why?", "Should we buy more?", "Who supplies it?", "What is its forecast?"])

def stock(x,rows,stamp):
    q=x.text
    p=next((p for p in rows if p["code"]==x.code),None)
    if x.explain and p and x.follow and x.intent in ("buy","attention","stock"):
        a=purchase(p,stamp,x.intent)
        a["answer"]=a["reason"]
        a["reason"]=f"Safety buffer · {p['safety']:,}. An open order counts toward planning but cannot be shipped yet."
        return a
    if x.code and not p:return clarify("Choose an existing product in Stock.")
    source="inventory.csv · "+day(stamp)
    if x.intent=="attention":return purchase(p or first(rows),stamp,"attention")
    if x.intent=="buy":
        if p:return purchase(p,stamp)
        due=[r for r in rows if r["due"]]
        return result("buy",f"Review {len(due)} purchase requests for {sum(r['quantity'] for r in due):,} units · {money(costs(due))}.",
          "Available units plus open orders have reached each product’s reorder point.",[(r["code"],f"{r['quantity']:,} units · {money(costs([r]))}") for r in due],
          source+" · suppliers.csv · INV-01","Review requests","inventory/due","Estimates only. Check open orders and obtain approval before placing each order.",suggest=["Which products are low on stock?","What is the approval policy?"])
    if x.intent=="supplier":
        if not p:
            if has(q,"lead time|unit cost|minimum|order multiple|how long") and not x.rank and not has(q,"fastest|slowest|shortest|longest"):return clarify("Which product’s supplier terms do you need?",["Who supplies RM-005?"])
            if x.rank or has(q,"fastest|slowest|shortest|longest"):
                if not has(q,"lead time|delivery|shortest|fastest|slowest|longest"):return clarify("Compare suppliers by delivery time or select a product to see its cost.")
                fn=min if has(q,"fastest|shortest|lowest|least") else max
                days=fn(r["lead"] for r in rows)
                rows=[r for r in rows if r['lead']==days]
                title=f"{days} days · "+", ".join(sorted({r['supplier'] for r in rows}))
            else:title=f"{len(set(r['supplier'] for r in rows))} suppliers in the catalogue."
            return result("supplier",title,"Lead times depend on the product.",[(r["code"],f"{r['supplier']} · {r['lead']} days") for r in rows],"suppliers.csv","Check supplier terms","analyst/sample3")
        return result("supplier",f"{p['supplier']} supplies {x.code} at {money(p['cost_sen'])} per unit.",
             f"Lead time is {p['lead']} calendar days from confirmation. Minimum {p['minimum']:,} units, in multiples of {p['multiple']:,}.",
             [("Product",p['name'])],"suppliers.csv · PUR-01","Check purchase plan","inventory/"+x.code,"Confirm dates and prices with the buyer.",code=x.code,suggest=["Should we buy more?","How much is available?"])
    if x.intent=="forecast":
        group=[p] if p else rows
        if any("forecast" not in r for r in group):return clarify("Insufficient demand history for a forecast.",state="unavailable")
        if has(q,"revenue|profit|price|next year|next week|next quarter") or re.search(r"\b(?!30\b)\d+ days?\b",q):
            return clarify("Only the next 30 days of unit demand are forecast.",["Show the 30-day demand forecast"],"unavailable")
        forecast=sum(r["forecast"] for r in group)
        return result("forecast",f"{forecast:,} units of demand forecast over 30 days"+(" for "+x.code if p else "")+".",
          f"From {day(group[0]['predicted'][0][0])} to {day(group[0]['predicted'][-1][0])}. Based on recorded demand through {day(engine.company().sales[-1].day)}.",
          [(r['code'],f"{r['forecast']:,} units") for r in group],"daily_demand_sales.csv · local demand regression","See demand history","inventory/"+x.code,
          "Estimated demand only. Missing history between the last sale and the snapshot is not recorded as zero.",code=x.code,suggest=["Should we buy more?","Which product needs attention?"])
    if p:
        if has(q,"why|order more") and p["low"]:return purchase(p,stamp,"stock")
        lead=""
        if has(q,"ship|dispatch|send|fulfil|fulfill"):
            count=re.search(r"\b(\d[\d,]*)\s*(?:units?|pieces?|pcs)\b",re.sub(r"\brm[- ]?\d{3}\b","",x.raw,flags=re.I),re.I)
            if count:
                if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+)",count[1]) or re.search(r"[-.]\d+\s*(?:units?|pieces?|pcs)\b",x.raw,re.I):
                    return clarify("Enter a positive whole number of units and a product code.")
                requested=int(count[1].replace(",",""))
                if not requested:return clarify("How many units would you like to ship?")
                gap=requested-p['available']
                lead=f"No. Short by {gap:,} units. " if gap>0 else f"Yes, stock covers {requested:,} units. "
        return result("stock",lead+f"{p['code']} · {p['available']:,} available to ship, {p['held']:,} on hold, {p['incoming']:,} incoming.",
            f"{p['name']} in bin {p['bin_location']}. {p['on_hand']:,} on hand less {p['held']:,} held."+(f" Next receipt expected {day(p['receipt'])}." if p["incoming"] else ""),
            [("Safety stock",f"{p['safety']:,}"),("Reorder point",f"{p['threshold']:,}"),("Physical value",money(p['on_hand']*p['cost_sen']))],
            source+" · suppliers.csv","See the stock timeline","inventory/"+x.code,"Incoming units cannot ship yet. Availability is based on the dated snapshot.",code=x.code,suggest=["Should we buy more?", "Who supplies it?", "What is its forecast?"])
    def total(k):return sum(r[k] for r in rows)
    target="inventory"
    if has(q,"low|running low|below safety"):
        group=[r for r in rows if r["low"]];target+="/low"
        answer=f"{len(group)} products below safety stock · "+", ".join(r['code'] for r in group)
        reason=f"{sum(bool(r['incoming']) for r in group)} have deliveries pending. Compare available plus incoming against the reorder point."
    elif has(q,"risk|shortage|run out|running out"):
        group=[r for r in rows if r.get("risk")];target+="/risk"
        if not any("forecast" in r for r in rows):return clarify("No forecast available to assess shortages.",state="unavailable")
        answer=f"{len(group)} {'product faces' if len(group)==1 else 'products face'} a projected shortage before replenishment."
        reason="Assumes on-time receipts and prompt approval of recommended purchases."
    elif has(q,"excess|overstocked"):
        group=[r for r in rows if r["excess"]];target+="/excess"
        answer=f"{len(group)} products exceed their target stock level."
        reason="Check open orders before purchasing more."
    elif has(q,"delivery|incoming|inbound|arriving|arrive|on order|arrives"):
        group=sorted([r for r in rows if r["incoming"]],key=lambda r:str(r["receipt"]))
        answer=f"{total('incoming'):,} units are incoming across {len(group)} products."
        reason="Earliest expected receipt · "+day(group[0]['receipt']) if group else "No open orders."
    elif has(q,"quality|hold|held|blocked|quarantine"):
        group=[r for r in rows if r["held"]];target+="/held"
        answer=f"{total('held'):,} units on hold across {len(group)} products."
        reason="Held goods count as physical stock. They cannot ship until cleared."
    else:
        group=rows
        answer=f"{total('available'):,} available to ship · {total('on_hand'):,} on hand less {total('held'):,} held."
        reason=f"Physical value including holds · {money(sum(r['on_hand']*r['cost_sen'] for r in rows))}. {total('incoming'):,} incoming units are excluded."
    return result("stock",answer,reason,[(r["code"],f"{r['available']:,} available · {r['held']:,} held · {r['incoming']:,} incoming"+(" · "+day(r["receipt"]) if r["incoming"] else "")) for r in group],source+" · suppliers.csv","Review stock",target,suggest=["Which product needs attention?","What should we buy today?"])

from functools import lru_cache

@lru_cache(1)
def quality_summary(version):
    import analytics
    a=analytics.preview(sample="Demand & sales")
    d=analytics.analyse(a["token"])
    return {k:d[k] for k in ("count","missing","duplicates","source","flags")}

def ask(question,context=None,token=""):
    question=question.strip()
    if not question:return clarify("Ask about stock, sales or a procedure.",SUGGEST)
    ctx=context or {}
    c=engine.company()
    x=parse(question,c.inventory,[iso_month(d) for d in c.months],ctx,snapshot=c.as_of)
    if token:
        import analytics
        a,scope,*_=analytics.get(token,tuple)
        response=analytics.ask(token,question,{**ctx,"intent":"sales"} if ctx.get("metric") else ctx)
        table=response.get("table") or {}
        context=response.get("context") or {}
        return result("table",response["message"],"Only the selected analysis is in scope.",[(str(r[0])," · ".join(str(v) for v in r[1:])) for r in table.get("rows",[])[:12]],scope,"Open this analysis","analyst",metric=context.get("metric",""),period=context.get("period",""),code=context.get("code",""))
    if x.error:return clarify(x.error,SUGGEST)
    review=has(x.text,"business review|business problem|action plan|five checks|run checks|business recommendation|business assistant|multi agent")
    mixed=x.intent=="approval" and has(x.text,"reorder|restock|purchase plan") and has(x.text,"cost|how many|what should|which product")
    if (review and x.intent in ("unknown","attention","clarify","buy","stock")) or mixed:
        if x.code:
            row=next((r for r in engine.inventory()["items"] if r["code"]==x.code),None)
            if not row:return clarify("Select a product from the catalogue.")
            a=purchase(row,c.as_of)
            a.update(href="workflow/"+row["code"],action="Prepare the five-step review")
            return a
        if review and x.intent!="buy" and not has(x.text,"purchase|reorder|order|buy|planning"):
            b=briefing()
            return result("attention",b["priorities"][0]["title"] if b["priorities"] else "No urgent checks.",
                "Open a review to compare stock, sales and procedure evidence before acting.",
                [(v["title"],v["action"]) for v in b["priorities"]],"Daily briefing · "+day(b["date"]),
                "Choose a business review","workflow","Recommendations need human review.")
        x.intent="buy"
        a=stock(x,engine.inventory()["items"],c.as_of)
        rule=policy(parse("Who approves purchase orders?"),verified())
        if rule and rule.reference:
            a["reason"]+=" "+rule.text
            a["source"]+=" · "+rule.reference
        a.update(href="workflow/purchasing",action="Prepare the purchasing review")
        return a
    if x.intent=="no_action":return clarify("I can explain or prepare a recommendation. Only an authorised person can act on it.",SUGGEST,"no_action")
    if x.intent=="profit":return clarify("Profit cannot be calculated from sales alone. I need complete costs and expenses. Would you like revenue instead?",SALES_QUESTIONS,"unavailable")
    if x.intent=="sales":
        return sales(x,c.sales)
    if x.intent in ("stock","supplier","buy","attention","forecast"):
        return stock(x,engine.inventory()["items"],c.as_of)
    if x.intent=="benchmark":
        d=laboratory.compare()
        shared=d['shared']
        if d.get("review") and not shared:
            study=d["review"]
            scope=f"One of {len(d['questions'])} business questions has a verified pair. "
            answer=("There is no Claude reply in the verified Q01 comparison." if has(x.text,"claude") else
                    "ChatGPT and Google Gemini each matched all four Q01 inventory checks.")
            return result("benchmark",answer+" Response times were not measured. Timed comparison pending.",
                scope+study["advice"],[("Compared",", ".join(m["name"] for m in study["models"])),("Net change",study["checks"][2]["value"]+" pieces")],
                "Manual benchmark · Q01 · inventory.csv","Review both replies","benchmark",
                "Both versions are unknown. One pair cannot establish a general ranking.")
        return result("benchmark",f"{len(d['questions'])} business questions · {shared} shared scored questions." if shared else f"Comparison pending. {len(d['questions'])} business questions are available.",
            " ".join(d["tips"][:2]),[("Selected models",", ".join(d["run"]["models"])),("Scoring",d["formula"])],"Manual benchmark · "+d["run"]["name"],"Open comparison","benchmark","Human ratings and recorded times apply only to this test.")
    if x.intent=="table":
        d=quality_summary(engine.signature())
        return result("table",f"{d['count']:,} sales rows · {d['missing']} missing cells · {d['duplicates']} duplicate rows.",
            f"{d['flags']['count']} rows flagged for review. Unusual values can be valid.",[],d["source"],"Review data quality","analyst/sample0")
    if x.intent=="term":
        for t,v in TERMS.items():
            if t in x.text:return result("term",v,t.capitalize(),source="Stock planning definitions · INV-01 / QUA-01",action="See products",href="inventory")
    if x.intent in ("approval","policy","unknown"):
        docs=verified()
        matched=policy(x,docs)
        if not matched and x.intent not in ("approval","unknown"):
            matched=assistants.ka.ask(docs,question)
        if matched and matched.reference:
            return result(x.intent,matched.text,"The matching rule is in the sample company procedures.",
                [("Original wording",matched.evidence)],matched.reference,"Read the procedure","knowledge/"+matched.reference.split(" · ")[0],
                "Check the current procedure before acting.",suggest=["Who approves an RM 5,000 order?","Who can clear a quality hold?"])
    if x.intent=="clarify":return clarify("Which measure do you mean — sales revenue, units sold or available stock?",SUGGEST)
    return clarify("I can't verify that from the available records. Try a product code, a sales period or a company procedure.",SUGGEST,"unsupported")

def briefing():
    d=engine.inventory()
    rows=d["items"]
    stamp=d["date"]
    priorities=[]
    def card(title,why,action,approval,source,href):
        priorities.append(dict(title=title,why=why,action=action,approval=approval,source=source,href=href))
    due=[p for p in rows if p["due"]]
    low=[p for p in rows if p["low"]]
    held=[p for p in rows if p["held"]]
    incoming=[p for p in rows if p["incoming"]]
    for r in rows:
        if r.get("overdue") or r.get("risk"):
            card(r["code"]+" · Check supply","An expected delivery is overdue." if r.get("overdue") else "Possible shortage on "+day(r["risk"])+".","Confirm supply with the buyer.","Any new order needs approval.","inventory.csv · demand forecast","inventory/"+r["code"])
    for r in sorted(low,key=lambda p:p['available']/max(1,p["safety"])):
        card(f"{r['code']} · {r['name']}",f"{r['available']:,} available, below the safety level of {r['safety']:,}. "+
            (f"{r['incoming']:,} due {day(r['receipt'])}." if r['incoming'] else "No confirmed delivery."),
            "Alert the buyer and confirm the receipt." if r["incoming"] else "Alert the buyer and review replenishment.",
            "No approval needed to flag low stock. New orders require approval.","inventory.csv · INV-01","inventory/"+r["code"])
    if held:card(f"{sum(p['held'] for p in held):,} units on hold","These pieces cannot ship.","Keep them separate and check the inspection records.","Quality Supervisor must clear each hold.","inventory.csv · QUA-01","inventory/held")
    if due:card(f"{len(due)} requests · {money(costs(due))}","Available plus incoming is at or below the reorder point.","Check open orders, then review the suggested quantities.","Manager approval required per purchase order.","inventory.csv · suppliers.csv · PUR-01","inventory/due")
    monthly=engine.overview()["monthly"]
    sales_note=""
    if len(monthly)>=2:
        a,b=monthly[-2:]
        diff=b['sen']-a['sen']
        pct=f"{100*abs(diff)/a['sen']:.1f}%" if a["sen"] else money(abs(diff))
        sales_note=f"{pretty(b['month']).split()[0]} revenue "+(("fell " if diff<0 else "rose ")+pct if diff else "was flat")
        card(sales_note,f"{pretty(a['month'])} · {money(a['sen'])} → {pretty(b['month'])} · {money(b['sen'])}.","Compare sales by product. The change alone cannot explain the cause.","No approval required to investigate.","daily_demand_sales.csv","analyst/sample0")
    return dict(date=stamp,end=d["end"],warning=d["warning"],priorities=priorities,low=len(low),covered=sum(bool(p["incoming"]) for p in low),
        incoming=sum(r['incoming'] for r in incoming),held=sum(r['held'] for r in held),due=len(due),cost=money(costs(due)),sales=sales_note,
        focus=first(rows)["code"] if rows else "")
