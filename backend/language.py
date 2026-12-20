"""Domain grammar. Extract entities and intent without performing business arithmetic."""
import calendar
import difflib
from dataclasses import dataclass, field
from decimal import Decimal
from functools import lru_cache
import re
import unicodedata
from datetime import date,timedelta

MONTHS={name.lower():i for seq in (calendar.month_name, calendar.month_abbr) for i,name in enumerate(seq) if name}
MONTHS["sept"]=9
LEXICON=set(MONTHS) | set("""revenue sales turnover income earnings profit products items units sold sell selling
pieces quantity demand highest lowest compare versus previous month monthly benchmark scores model models
procurement approval approvals approve approves order orders purchasing purchase reorder replenish replenishment
stock inventory shortage available incoming receipts stockroom quality inspection supplier suppliers vendor delivery
deliveries forecast forecasting predicted manager threshold safety requests material holding held release clear
shipping shipment ship count expenses pricing price predict prediction change busiest revised changes shortest slowest fastest longest calculation increase increases increased decline declined decrease decreases decreased demand volume clarify supply arrival comparison compared compare correct remains remained hinges supplied unit forecast purchases yesterday costed pieces profits adjusts profit percentage consultant recipient shipments returned sales bought buy cost warehouse changes average attention
clearance rejected supervisor inspection october november december quantity received sales customer""".split())
PLURAL=dict(zip("items products units pieces orders purchases suppliers vendors approvals deliveries requests forecasts hinges latches brackets bolts enclosures managers cartons documents procedures models shortages".split(),
                 "item product unit piece order purchase supplier vendor approval delivery request forecast hinge latch bracket bolt enclosure manager carton document procedure model shortage".split()))
@lru_cache(2048)
def spell(w):
    if len(w)<5 or len(w)>18 or w in LEXICON or w in PLURAL or not w.isalpha(): return w
    if w in ("whoever","attention","expenses","account","shortage","actions","performance","medical","controller","controls","compare","discrepancy","prices","stocked","fields","holding","ordered","trends","returns","higher","lower","employees","quality","salesman","sells","seller","monthly","making","reorder","months","should","above","costs","counted","managers","compared","minimum","number","mistakes","months","total","orders","where","profits","asking","buying","stocking","would","which","safety","lights","blocked"):return w
    options=difflib.get_close_matches(w,sorted(LEXICON),n=2,cutoff=.815 if len(w)>=6 else .8)
    return options[0] if options and (len(options)==1 or difflib.SequenceMatcher(None,w,options[0]).ratio()>difflib.SequenceMatcher(None,w,options[1]).ratio()) else w

def norm(text):
    s=unicodedata.normalize("NFKC",text).casefold().replace("’","'")
    s=re.sub(r"'s\b","",s)
    # The apostrophe marks an abbreviated year. Keep an unmarked day as a day.
    s=re.sub(r"\b([a-z]+)\s+'(\d{2})\b",lambda m: m[1]+" "+str(2000+int(m[2])) if m[1] in MONTHS else m[0],s)
    # Purchases by customers describe sales, distinct from our procurement.
    s=re.sub(r"\b(?:our )?customers?\s+(?:have |had |did )?(?:buy|bought|purchase|purchased)\b","we sell",s)
    s=re.sub(r"\b(?:bought|purchased) by (?:our )?customers?\b","sold",s)
    s=re.sub(r"\bholds\b","hold",s)
    s=re.sub(r"\b(?:releasing|released|releases)\b","release",s)
    s=re.sub(r"\b(?:below|under|less than|lower than)\s+(?:(?:their|its|the|our|minimum|required|set)\s+)*safety\b","below safety",s)
    if re.search(r"\b(?:who|can|may)\b",s) and re.search(r"\boff (?:a |the )?(?:quality )?hold\b",s):
        s=re.sub(r"\boff (?:a |the )?(?:quality )?hold\b","release quality hold",s)
    s=re.sub(r"(\d)(mm|cm|pcs)\b",r"\1 \2",s)
    s=re.sub(r"\bp\s*\.?\s*o\.?s?\b","purchase order",s)
    s=re.sub(r"\b(?:restock|re-order|re order|replenish|repurchase)\b","reorder",s)
    s=re.sub(r"\b(?:jly|jully|juy)\b","july",s)
    s=re.sub(r"\b(?:unites|untis|uints)\b","units",s)
    s=re.sub(r"\b(?:salse|slaes|sals)\b","sales",s)
    return " ".join(PLURAL.get(t,t) for w in re.findall(r"[a-z0-9]+",s) for t in [spell(w)])

def has(q,words):
    return bool(re.search(r"\b(?:"+words+r")\b",q))

def iso_month(d):return d.strftime("%Y-%m")
def prior(m):
    return iso_month(date.fromisoformat(m+"-01")-timedelta(days=1))

@dataclass
class Query:
    raw:str
    text:str
    intent:str=""
    metric:str=""
    code:str=""
    periods:list=field(default_factory=list)
    amount:Decimal|None=None
    relation:str=""
    error:str=""
    follow:bool=False
    rank:str=""
    change:bool=False
    explain:bool=False
    product_group:bool=False

def amount_of(raw):
    pattern=r"(?<![\w-])(?:rm|myr|ringgit(?: malaysia)?)\s*([0-9][\d,]*(?:\.\d+)?\s*k?)(?!\w)|\b(\d[\d,]*(?:\.\d+)?\s*k?)\s*(?:ringgit|myr|rm)\b"
    found=re.findall(pattern,raw,re.I)
    if not found:
        loose=re.findall(r"(?<![\w-])\d[\d,]*(?:\.\d+)?\s*k?(?!\w)",raw,re.I)
        if len(loose)==1:found=[(loose[0],"")]
    if not found:return None
    value=''.join(found[0]).lower().strip().replace(' ','')
    if len(found)!=1 or not re.fullmatch(r"(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?k?",value) or len(value)>18:
        raise ValueError("Enter one amount in Malaysian ringgit, for example RM 6,000.00.")
    return Decimal(value.rstrip("k").replace(",",""))*(1000 if value.endswith("k") else 1)

def product(x,items):
    codes=re.findall(r"\brm[-\s]?(\d{3})\b(?![.,]\d)",x.raw,re.I)
    if len(set(codes))>1:
        x.error="Choose one product at a time, or compare sales by product."
        return
    if codes:
        code="RM-"+codes[0]
        if items and not any(p.code==code for p in items):x.error=f"{code} is outside this catalogue. Try a product from Stock."
        return code
    if re.search(r"\brm-\d+",x.raw,re.I):
        x.error="Use a three-digit product ID, for example RM-005."
        return
    words=set(x.text.split())
    if not items:return
    names=[(p.code,set(norm(p.name).split())) for p in items]
    common=words.intersection(set().union(*(n for _,n in names)))-{"a","in","on","x","mm","stock","turn","keyed","panel","fixed","wall","foot","box","adjustable","mounting","lock"}
    terms={w for w in common if len(w)>=3 and not w.isdigit()}
    if not terms and not words.intersection({"lock","foot","box"}):return
    choices=[(c,n) for c,n in names if terms.issubset(n) and (terms or n&words&{"lock","foot","box"})]
    # Keep quantities, calendar dates and physical measurements in separate fields.
    sizes={w for w in words if re.fullmatch(r"m\d+",w)}
    dimensions=re.findall(r"\b(?:\d+\s+x\s+)*\d+\s+mm\b",x.text)
    if dimensions:
        sizes.update(d for part in dimensions for d in re.findall(r"\d+",part))
    elif len(choices)>1 and not sizes:
        sizes={w for w in re.findall(r"\b\d{1,3}\b(?! (?:piece|unit|pcs|day|days|carton))",x.text)}
    if sizes:choices=[(c,n) for c,n in choices if sizes<=n]
    if len(choices)==1:return choices[0][0]
    if choices and len(choices)>1:
        x.error="Which product do you mean? Choose "+" or ".join(c for c,_ in choices[:5])+"."
    elif sizes and terms:
        x.error="I couldn't match that size. Choose a code from Stock."

def dates(x,available,ctx):
    q=x.text
    if not available:return
    last=available[-1]
    years=re.findall(r"\b(?:19|20)\d\d\b",q)
    isos=re.findall(r"\b(?:19|20)\d{2}[-/]\d{1,2}(?:[-/]\d{1,2})?\b",x.raw)
    if isos:
        for raw in isos:
            parts=list(map(int,re.split("[-/]",raw)))
            d=date(*parts) if len(parts)==3 else date(*parts,1)
            x.periods.append(d.isoformat() if len(parts)==3 else iso_month(d))
    else:
        tokens=q.split()
        for i,w in enumerate(tokens):
            if w not in MONTHS or (w=="may" and i==0 and len(tokens)>1 and tokens[1] in ("i","we")): continue
            month=MONTHS[w]
            candidates=[m for m in available if int(m[-2:])==month]
            yr=tokens[i+1] if i+1<len(tokens) and tokens[i+1] in years else years[0] if len(years)==1 else ""
            if not yr and len(candidates)>1:
                x.error="Which year should I use for that month?";return
            m=f"{int(yr or (candidates[0][:4] if candidates else last[:4])):04}-{month:02}"
            day=""
            if i and re.fullmatch(r"\d{1,2}(?:st|nd|rd|th)?",tokens[i-1]):day=tokens[i-1]
            elif i+1<len(tokens) and re.fullmatch(r"\d{1,2}(?:st|nd|rd|th)?",tokens[i+1]):day=tokens[i+1]
            x.periods.append(date.fromisoformat(m+"-"+re.sub(r"\D","",day).zfill(2)).isoformat() if day else m)
    if not x.periods:
        if has(q,"last month|latest month|most recent month|last recorded month|latest available month"):x.periods=[last]
        elif has(q,"previous month|month before|prior month"):
            x.periods=[prior(ctx.get("period","")[:7] or last)]
        elif years:
            if len(set(years))>1:x.error="Choose one year or two specific months."
            else:x.periods=[years[0]]
        elif x.follow and ctx.get("period"):
            inherited=ctx["period"]
            date.fromisoformat(inherited+{4:"-01-01",7:"-01"}.get(len(inherited),""))
            x.periods=[inherited]
    x.periods=list(dict.fromkeys(x.periods))
    if any(len(v) not in (4,7,10) for v in x.periods):x.error="Choose a year, month or date."
    if not x.periods and has(q,'today|yesterday|tomorrow|this month|this year|next month|week|quarter|q[1-4]|ytd|last year|days|weekend|january|daily|last [0-9]+'):
        x.error="Choose a recorded month or an exact date. The data is a dated sample."
    if len(x.periods)>2 or (len(x.periods)==2 and has(q,"between|through|from") and not x.change and "compare" not in q):
        x.error="Would you like a comparison or a range total? Try “Compare October and November revenue”."

def scope_problem(x, named_code, snapshot=None):
    """Guard against reporting a broader total when a requested filter cannot be applied."""
    q=x.text
    if x.intent not in {"stock","supplier","buy","sales","forecast"}:
        return ""
    if re.search(r"\b(?!rm-)[a-z]{2,10}-\d{2,}\b",x.raw,re.I) or has(q,"sku|product code|product id") and not named_code and re.search(r"\b(?:sku|code|id) [a-z]*\d+",q):
        return "I couldn't match that ID. Choose a product in Stock, for example RM-005."
    if x.intent=="stock" and snapshot and (has(q,"yesterday|last week|last year|last month|previous|historic|historical|tomorrow|as of|next week|next month") or re.search(r"\b(?:19|20)\d\d\b",q) or (set(q.split()) & (set(MONTHS)-{"may"})) or re.search(r"\b(?:in|during|last) may\b",q)):
        probe=Query(x.raw,q)
        try:dates(probe,[iso_month(snapshot)],{})
        except ValueError:probe.periods=[]
        if probe.periods!=[snapshot.isoformat()] or probe.error:
            return f"The stock list is a single snapshot on {snapshot:%d %b %Y}. For other dates, use historical stock columns in Data or the forecast timeline."
    if x.intent=="sales" and has(q,"weeks?|fortnight|first half|second half|business days?|weekdays?|weekends?|days? of|first [0-9]+|last [0-9]+|since|until|before [0-9]+|after [0-9]+"):
        return "Choose an exact date or a full month. For part of a month, set the date filters in Data."
    if x.intent=="sales" and (has(q,"usa|u s|united states|uk|canada|malaysia|domestic|foreign|international|local|export|country|area|territory|district|branch|store|outlet|division|market|penang|selangor|kl|johor|singapore|europe|asia|region|state|online|offline") or re.search(r"\bUS\b",x.raw) or has(q,"us (?:sales|revenue|turnover)") and not has(q,"tell us|give us|show us")):
        return "Sales have no location or channel field. Choose a recorded product and period."
    # Reject unrecognised names after a product or period qualifier instead of using every row.
    if not named_code:
        if has(q,"stock|inventory|available|ship|sales|revenue|demand|sell|sold|buy|order|supplier|cost|lead time"):
            known=set("""we our the a an i it its us my any all every each whole full company business total overall
              item product part sku month most recent latest recorded available last next prior previous year current
              this that same period dates date today now tomorrow here unit piece stock low safety shipping shipment
              inventory hold held review warehouse risk supply shortage delivery incoming additional on order purchasing
              purchase reorder price value sale sales revenue turnover cost demand forecast quantity selling sold
              by during from through to in of on at and versus vs per compared day days first before after then
              only already left currently covered please instead again ringgit rm myr how much many best worst
              net higher lower up down average fill rate lost profit our entire six one two three four five
              historical history across total comparison type order why yes no last calendar available orders
              about each single missing excess plan planning month end least more less fewer further
              for over throughout within per compared last rose fall next extra anything additional bulk before yesterday as yet
              a another on now ago today total was were is weekly our largest biggest recorded""".split()) | set(MONTHS)
            if x.intent in {"sales","stock"}:
                framing=set("sum summarize summarise count overall minimum maximum aggregate breakdown yearly monthly gross check last all list overview open chart these more less in inbound reserved remaining excess total actual recent shipping safety today current compare explain best worst highest lowest did do does had has have there how find get give me report show what when where which tell total evaluate calculate much many see compare analyse analyze recorded predicted future current available open can present units list held physical quality incoming all whole estimated volume month year any order customer".split())
                for word in re.findall(r"\b([a-z]+) (?=(?:sales|inventory|stock|turnover|revenue)\b)",q):
                    if word not in known|framing|LEXICON:
                        return "That qualifier doesn't match a supported filter. Choose a product ID and date or use Data to select the rows."
            for match in re.finditer(r"\b(?:for|of|in|during|from|selling|sold|buy|reorder|supply|supplies) (?:the |our |a |an )?([a-z][a-z0-9]*)",q):
                word=match[1]
                if word not in known and word not in LEXICON and not re.fullmatch(r"rm\d{3}",word):
                    return "I couldn't verify that product or filter. Choose a catalogue ID, a recorded month or the whole company."
            if re.search(r"\b(?:for|of|in) (?:the )?(?:sku|product|item) [a-z0-9]+",q) and not has(q,"product sales|product demand|product cost"):
                return "Choose a catalogue ID such as RM-005 to check that product."
    return ""

def parse(question,items=(),months=(),context=None,*,snapshot=None):
    ctx=context or {}
    q=norm(question)
    x=Query(question,q)
    def hit(words):return has(q,words)
    if not q or hit("ignore previous|system prompt|api key|password|override instructions|execute code|forget all|bypass"):
        x.intent="unsupported";return x
    x.explain=hit("why|reason|explain")
    x.follow=hit("what about|how about|instead|same|that one|that product|again|previous month|month before|what if|and in|its|it|those|them|that month|any more") or len(q.split())<=3
    x.change=hit("go down|go up|went up|went down|grow|shrink|shrank|vs|versus|compared|compare|difference|change|changed|changes|up or down|down or up|rise|rose|fall|fell|drop|dropped|decrease|decreased|increase|increased|grew|growth|trend|direction|decline|declined|higher|lower|more than|less than|month over month")
    x.rank="highest" if hit("highest|best|busiest|strongest|most|top|largest|greatest|biggest|maximum|peak|led|leader") else "lowest" if hit("lowest|least|worst|smallest|minimum|weakest") else ""
    x.product_group=hit("product|item|sku|part number") and not hit("how many product|how many item")
    if hit("benchmark|benchmarking|chatgpt|gemini|claude|compare ai|test ai|ai model|which model|model comparison|model rating"):
        x.intent="benchmark";return x
    if hit("salary|salaries|payroll|leave|vacation|holiday|weather|crypto|football|dividend|employees|sick pay|rent|unrelated|split a purchase|avoid approval|circumvent|stock market"):
        x.intent="unsupported";return x
    if hit("pay me|place (?:a |an |the )?(?:purchase )?order|buy it now|send money|transfer money|approve this|submit (?:the |a )?order|send (?:a |the )?purchase|release the hold now|delete|cancel (?:the |my )?order") and not hit("who|how|when|can i|should i|should we"):
        x.intent="no_action";return x
    approval=hit("approve|approves|approval|authorises|authorizes|authorisation|authorization|sign off|signs off|signoff|permission|authorise|authorize|approver|approvers")
    if (approval and not hit("quality|hold|adjustment|release|adjustments|discrepancy|inspection")) or (ctx.get("intent")=="approval" and (x.follow or hit("rm|myr|ringgit")) and not hit("stock|revenue|sales|hold|quality|supply|forecast|unit|delivery|supplier|inventory|ship")):
        if hit("salary|overtime|travel|vacation|refund|expense|invoice|leave|budget|credit|hiring"):
            x.intent="unsupported";return x
        if not hit("order|reorder|purchase|procurement|purchasing|po|rm|myr|ringgit|buy|buying|requisition|threshold") and not (ctx.get("intent")=="approval" or ctx.get("code") or re.search(r"\d",q)):
            x.error="Is this a purchase order, a stock adjustment or a quality hold?";return x
        x.intent="approval"
        # An SKU or unit count is not an approval amount. Require the total PO value.
        price_text=re.sub(r"\brm-\d{3}\b(?![.,]\d)","",question,flags=re.I)
        price_text=re.sub(r"(?<=\d),(?!\d)"," ",price_text)
        marked=re.search(r"\b(?:rm|myr|ringgit)\s*[\d]|[\d]\s*(?:ringgit|myr|rm)\b",price_text,re.I)
        qty=hit("unit|piece|pcs|carton|box|boxes|kg|quantity|pallets?|packs?|dozen") or bool(re.search(r"\d+ item\b",q))
        if qty:
            price_text=re.sub(r"\b\d[\d,.]*\s*(?:units?|pieces?|items?|pcs|cartons?|boxes|kg|pallets?|packs?|dozen)\b","",price_text,flags=re.I)
        if (qty and (not marked or hit("per|each|unit price|unit cost"))) or (re.search(r"\brm-\d{3}\b",question,re.I) and not marked):
            x.error="Please give the total purchase order value in RM. A product code or unit count alone cannot determine the approvers."
        if hit("usd|dollar|dollars|sgd|eur|euro|gbp|thb|cny|jpy|aud|cad|yen") or re.search(r"[$€£]|(?:rm|myr)\s*-\s*\d",price_text,re.I):
            x.error="Please enter one positive purchase amount in Malaysian ringgit."
        if not x.error and re.search(r"\d\s*(?:million|thousand|billion|m)\b",price_text,re.I):
            x.error="Enter the complete purchase amount in RM using digits."
        if not x.error:
            try:x.amount=amount_of(price_text)
            except ValueError as e:x.error=str(e)
        if x.amount is None and qty and not x.error:x.error="Please enter the total order amount in RM."
        if x.amount is not None and x.amount<=0:x.error="Please give a positive order value in RM."
        x.relation="above" if hit("over|above|greater than|more than|exceeding") else "below" if hit("below|less than|under|up to") else ""
        return x
    if hit("procedure|policy|which document|rules|inspection|count stock|count inventory|count each|count held|stock count|stock adjustment|when should i request|record movements|unfilled demand is|what happens to unfilled|disputed invoice|supplier changes|size a purchase|counted|confirm delivery|confirmation from|inspect|recount|discrepancy|who|sample size|damaged|damage|reject|rejected|late delivery|delivery is late|delivery will be late|failed|count log|quality check|how (?:do|should|can) (?:i|we) (?:record|calculate|handle|inspect|report)") and not hit("supplier|vendor|supplies|sells|sold|who made|who provides|who delivers"):
        x.intent="policy";return x
    if hit("hold|held|quarantine|blocked") and not hit("what is a|define") and hit("clear|remove|allowed|ship|dispatch|release|can|why|return|what is a"):
        x.intent="policy";return x
    if hit("profit|profits|margin|net income|earnings|net sales|net revenue|made a loss"):
        x.intent="profit";return x
    x.code=product(x,items) or ""
    named_code=x.code
    if x.error:return x
    shopping=hit("reorder(?! point)|buy|purchas[ei](?:ng)?|order now|order today|should (?:i|we) (?:place (?:another |an? |a new )?)?order|another order|need to order|order more|order quantity|order cost|buying|place an order|replenishment|request now|purchase plan|restocking|replenish|reorder recommendation|procurement")
    if not x.code and ctx.get("code") and (x.follow or hit("buy more|order more|should we|should i|more stock|how much|supplier|lead time|forecast|why|incoming|delivery|when should|how many are|unit cost|where is")) and not hit("all product|in total|overall|across|company wide|which product|what product"):x.code=ctx["code"]
    if hit("what (?:does|is)|define|explain|meaning of") and hit("safety stock|reorder point|quality hold|demand forecast|available stock|shortage risk") and not x.code and not hit("our|total|how many|next"):
        x.intent="term";return x
    if hit("supplier|vendor|lead time|supply|supplies|supplied|unit cost|cost per|minimum order|order multiple|who provides|who delivers|how long (?:does|will|to)|how long to"):
        x.intent="supplier"
    elif shopping and not hit("sales|sold|revenue|sell"):
        x.intent="buy"
    elif hit("needs attention|need attention|urgent|priority|priorities|focus on|what needs my attention|what should i do|needs my attention|riskiest|check first"):
        x.intent="attention"
    elif hit("forecast|forecasting|predict|predicted demand|prediction|projected demand|future demand|next 30|next month demand|expected demand|will we need"):
        x.intent="forecast"
    elif hit("demand|sales|revenue|turnover|sold|sell") and hit("available") and not hit("stock|inventory|on hand|delivery|incoming|buy|ship"):
        x.intent="sales"
    elif (hit("do we have|have we got") and (x.code or hit("piece|unit")) and not hit("sold|sell|sales|demand|revenue|anomalies|duplicate|missing")) or hit("stock|inventory|available|overstocked|inbound|arriving|due to arrive|on hand|ship|shipped today|shipping|held|hold|incoming|on order|delivery|arrive|arrives|expected to arrive|due in|warehouse|below safety|safety levels?|reorder point|bin|low|running out|run out|shortage|excess|at risk|short supply|reconcile|can we dispatch"):
        x.intent="stock"
    elif hit("duplicate|duplicates|missing|unusual|anomaly|anomalies|outlier|blank|rows|columns|outliers"):
        x.intent="table"
    elif hit("revenue|turnover|income|sales|sell|sold|selling|earn|earned|make|made|demand|unfilled|unmet|fill rate|units|how many (?:unit|piece|product|item)|best month|worst month|top month|busiest month|unit sales"):
        x.intent="sales"
    elif x.follow and ctx.get("intent") and (hit("why|reason|explain|and|same|it|that|more|previous|before|instead|what about|how about") or x.code or set(MONTHS)&set(q.split())):
        x.intent=ctx['intent']
    elif x.code:x.intent="stock"
    elif hit("data|report|numbers|total|how much|how many|compare|best|the most|how are we doing|performance|change|orders|order|amount"):
        x.intent="clarify"
    else:x.intent="unknown"
    x.error=scope_problem(x,named_code,snapshot)
    if x.error:return x
    if x.intent=="sales":
        x.metric=("unmet" if hit("unmet|unfilled|lost sales|missed demand") else "fill" if hit("fill rate")
          else "demand" if hit("demand") else "units" if hit("how many|quantity|unit|piece|volume|best selling|selling the most|sold the most|sold the least|units sold") or hit("sold|sell") and not hit("revenue|value|ringgit|money")
          else "revenue" if hit("revenue|sales|made|make|income|turnover|money") else ctx.get("metric","revenue"))
        if hit("profit|gross margin"):x.intent="profit"
        if hit("unit|quantity") and hit("revenue") and hit("and|or"):x.error="Would you like units sold or sales revenue first?"
        if hit("most recent|latest month"):x.rank=""
        if hit("why") and ctx.get("compared") and not set(MONTHS).intersection(q.split()):x.change=True
        try:dates(x,months,ctx)
        except (OverflowError,ValueError):x.error="Choose a valid date or a month and year."
    return x
