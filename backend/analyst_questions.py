"""A small, explicit question grammar. No model, generated code or external requests."""
import calendar
from datetime import date
import re
from dataclasses import dataclass

import pandas as pd

from analyst_data import label, breakdowns, by_dimension, quantity

ALIASES = {
    "sales_revenue_myr": ("revenue","sales revenue","sales","sales amount"),
    "sales_units": ("units sold","sales units","sold","pieces sold","unit sales","best selling"),
    "demand_units": ("demand","requested units","units requested"),
    "unmet_demand_units": ("unmet demand","lost sales"),
    "product_id": ("product","products","sku","item","items"),
    "product_name": ("product","products","item"),
    "supplier_name": ("supplier","suppliers","vendor"),
    "on_hand_units": ("stock","on hand","inventory","units on hand"),
    "available_units": ("available","available stock"),
    "on_order_units": ("on order","incoming","ordered"),
    "lead_time_days": ("lead time","delivery time"),
    "unit_cost_myr": ("unit cost","cost","purchase price"),
    "list_price_myr": ("list price","price"),
    "unit_price_myr": ("unit price","price"),
    "quality_hold_units": ("held","on hold","quality hold"),
}


@dataclass
class Answer:
    message: str
    rows: pd.DataFrame | None = None


def norm(value):
    return re.sub(r"[\W_]+"," ",str(value).casefold()).strip()


def has(q, phrase):
    return bool(phrase) and " "+phrase+" " in " "+q+" "


def matches(q, columns):
    results = []
    for c in columns:
        words = [norm(c), norm(label(c)), *ALIASES.get(c,())]
        size = max((len(word) for word in words if has(q,word)),default=0)
        if size:
            results.append((size,c))
    return [c for _,c in sorted(results,key=lambda r:-r[0])]


def examples(a):
    metric = a.metric
    options = ["How many rows are there?", "Which columns have missing data?", "How many duplicate rows?"]
    if metric:
        options = [f"What is the total {label(metric)}?", f"What is the average {label(metric)}?",
                   "Which numbers are unusual?"] + options
    if a.sample=="Demand & sales":
        return ["What is total revenue?", "Which product sold the most?",
                "Show revenue by month", "How many units sold in October 2026?",
                "What was the fill rate?", "Which numbers are unusual?"]
    if a.sample=="Inventory":
        return ["Which products need a reorder?", "How many units are on hand?",
                "What is the total available stock?", *options[-3:]]
    if metric and a.dimensions:
        options.insert(1,f"Show average {label(metric)} by {label(a.dimensions[0])}")
    return options[:6]


def answer(a,question):
    q = norm(question)
    unsupported = Answer("I can calculate one total, average, median, minimum, maximum or count at a time. "
                         "Use a column name or try one of the examples below.")
    if not q or re.search(r"\b(why|predict|forecast|tomorrow|next|recommend|will|cause|causes|correlation|versus|vs|compare|yesterday|growth|change)\b",q):
        return unsupported
    # Never silently expand an unsupported time range to the entire dataset.
    if re.search(r"\b(q[1-4]|quarters?|today|weeks?|last|previous|this month|this year|weekends?)\b",q):
        return Answer("Use a calendar month, a year or an exact date such as 2026-11-30.")
    # Restrict filters to an exact category, a known RM product ID, or a calendar period.
    keep = pd.Series(True,index=a.raw.index)
    scope = []
    equality = re.search(r"(?i)\bwhere\s+([^=]+?)\s*=\s*(.+?)\s*[?.]?$",question)
    if re.search(r"[!<>]=|==", question):
        return unsupported
    if equality:
        exact = [c for c in a.raw if norm(c)==norm(equality[1]) or norm(label(c))==norm(equality[1])]
        if len(exact)!=1:
            return Answer("Use a column heading in a filter, for example where Region = North.")
        col, value = exact[0], equality[2].strip().strip("'\"")
        keep &= a.raw[col].str.casefold().eq(value.casefold()).fillna(False)
        scope.append(f"{col} = {value}")
        q = q.partition(" where ")[0]
    elif re.search(r"\bwhere\b|[<>=]",question,re.I):
        return unsupported
    base = re.split(r"\bwhere\b",question,maxsplit=1,flags=re.I)[0]
    if re.search(r"\brm[- ]?(?!\d{3}\b(?![.,]\d))\d+|\brm-(?!\d{3}\b)",base,re.I):
        return Answer("Use a three-digit product ID such as RM-011.")
    if re.search(r"\b(?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|weekdays?|past|ytd)\b",q):
        return Answer("Use a calendar month, a year or an exact date such as 2026-11-30.")
    if re.search(r"\b(?:and|or)\b",q) and not any(
            re.search(r"\b(?:and|or)\b",norm(c)) and has(q,norm(c)) for c in a.raw):
        return unsupported
    if has(q,"per") and not any(has(q,norm(c)) and has(norm(c),"per") for c in a.raw):
        return Answer("Use “by” with a column name for grouped results, for example “Show revenue by product”.")
    iso = re.findall(r"\b(?:19|20)\d{2}[-/]\d{1,2}(?:[-/]\d{1,2})?\b",base)
    if len(iso)>1 or re.search(r"\b\d{1,2}[-/]\d{1,2}[-/]\d{4}\b",base):
        return Answer("Use one exact date in YYYY-MM-DD format.")
    if iso:
        if not a.dates:
            return Answer("No date column was recognised for this time filter.")
        parts = list(map(int,re.split("[-/]",iso[0])))
        try:
            dt = date(*parts) if len(parts)==3 else date(*parts,1)
        except ValueError:
            return Answer("Please enter a valid calendar date.")
        dates = next(iter(a.dates.values()))
        keep &= (dates.dt.date==dt if len(parts)==3 else
                 (dates.dt.month==dt.month) & (dates.dt.year==dt.year))
        scope.append(dt.isoformat() if len(parts)==3 else dt.strftime("%B %Y"))
        q = q.replace(norm(iso[0]),"period")
    code = re.search(r"\brm\s?(\d{3})\b",q)
    if code and ("product_id" not in a.raw or len(re.findall(r"\brm\s?\d{3}\b",q))>1):
        return unsupported
    if code:
        value = "RM-"+code[1]
        keep &= a.raw.product_id.eq(value).fillna(False)
        scope.append(value)
    months = [i for i in range(1,13) if any(has(q,name.lower()) for name in
                                          (calendar.month_name[i],calendar.month_abbr[i]))]
    years = re.findall(r"\b(?:19|20)\d\d\b",q)
    month_words = "|".join(n.lower() for n in (*calendar.month_name,*calendar.month_abbr) if n)
    if months and re.search(rf"\b(?:\d{{1,2}}(?:st|nd|rd|th)? (?:{month_words})|(?:{month_words}) \d{{1,2}}(?:st|nd|rd|th)?)\b",q):
        return Answer("For a specific day, use YYYY-MM-DD, for example 2026-11-30.")
    if len(months)>1 or len(years)>1 or (iso and (months or years)):
        return Answer("Choose one month or year at a time, or ask for totals by month.")
    if months or years:
        if not a.dates:
            return Answer("No date column was recognised for this time filter.")
        dt = next(iter(a.dates.values()))
        if months:
            keep &= dt.dt.month==months[0]
            scope.append(calendar.month_name[months[0]])
        if years:
            keep &= dt.dt.year==int(years[0])
            scope.append(years[0])
    if not keep.any():
        return Answer("No matching records were found.")
    if re.search(r"\b(before|after|excluding|except|since|between|until|over|under|above|below|greater than|less than|more than)\b",q):
        return unsupported
    supported = rf"(?:the (?:file|data|dataset|table|sheet)|(?:product )?rm ?\d{{3}}|{month_words}|(?:19|20)\d\d|period)"
    if re.search(rf"\b(?:for|in|during|from)\s+(?!{supported}\b)",q):
        return Answer("To filter one value, add “where Column = Value” to your question.")
    suffix = " · "+", ".join(scope) if scope else ""
    raw = a.raw.loc[keep]
    if re.search(r"\b(missing|blank|blanks|null|empty)\b",q):
        cols = matches(q, raw)
        missing = (raw[cols] if cols else raw).isna()
        counts = missing.sum()
        count = int(counts.sum())
        affected = int(missing.any(axis=1).sum())
        return Answer(f"{quantity(count, 'missing cell')} across {quantity(affected, 'record')}.{suffix}",
                      counts[counts.gt(0)].rename_axis("Column").reset_index(name="Missing cells") if count else None)
    if re.search(r"\b(duplicate|duplicates|repeated)\b",q):
        return Answer(f"{quantity(raw.duplicated().sum(), 'duplicate row')} after the first occurrence of each record.{suffix}")
    if re.search(r"\b(outlier|outliers|unusual|anomalies|anomaly)\b",q):
        cols = matches(q,a.numbers)
        flags = a.flags[a.flags.Record.isin(raw.index)]
        if cols:
            flags = flags[flags.Column.isin(cols)]
        if not (set(cols or a.numbers.columns)&set(a.tested)):
            return Answer("No eligible variable column has enough numerical data to scan.")
        count = flags.Record.nunique()
        return Answer(f"{quantity(len(flags), 'value')} flagged for review in {quantity(count, 'record')}.{suffix}",
                      flags.head(25) if len(flags) else None)
    if has(q,"reorder") or has(q,"reordering"):
        if not {"on_order_units","available_units","reorder_point_units"}<=set(a.numbers):
            return Answer("Reorder quantities require the inventory dataset.")
        n = a.numbers.loc[keep]
        mask = (n.on_order_units+n.available_units)<=n.reorder_point_units
        return Answer(f"{mask.sum()} products are at or below their reorder points.{suffix}",
                      raw.loc[mask].iloc[:50])
    if re.search(r"\b(columns|fields)\b",q):
        return Answer(f"{len(raw.columns)} columns.",pd.DataFrame({"Column":list(raw.columns)}))
    if re.search(r"\b(unique|distinct|different)\b",q) or q.startswith("how many products") or q.startswith("how many suppliers"):
        selected = matches(q,raw)
        if selected:
            c = selected[0]
            return Answer(f"{raw[c].nunique():,} distinct nonblank values in {label(c)}.{suffix}")
    if re.search(r"\b(rows|records|entries)\b",q) and (
            not matches(q,a.numbers) or has(q,"how many") or has(q,"count")):
        if has(q,"by"):
            if has(q,"month") and a.dates:
                key = "__month__"
            else:
                keys = matches(q,a.dimensions)
                if not keys:
                    return unsupported
                key = keys[0]
            counts = by_dimension(a,key).loc[keep].value_counts()
            return Answer(f"Records by {breakdowns(a)[key]} across {len(counts):,} groups.{suffix}",
                          counts.head(50).rename_axis("Group").reset_index(name="Records"))
        return Answer(f"{quantity(len(raw), 'record')}, including {quantity(raw.duplicated().sum(), 'repeated row')}.{suffix}")
    if has(q,"fill rate") and {"sales_units","demand_units"}<=set(a.numbers):
        n = a.numbers.loc[keep]
        amount = n.demand_units.sum()
        return Answer(f"Demand fill rate is {100*n.sales_units.sum()/amount:.2f}% for {len(n):,} records."
                      if amount else "There is no recorded demand to calculate a rate.")
    metric_keys = matches(q,a.numbers)
    if not metric_keys:
        return unsupported
    col = metric_keys[0]
    trailing = q.partition(" of ")[2]
    if trailing and not matches(trailing,a.numbers) and not scope:
        return unsupported
    group_keys = matches(q,a.dimensions)
    dim = group_keys[0] if group_keys else None
    if (has(q,"month") or has(q,"monthly")) and a.dates:
        dim = "__month__"
    if (has(q,"day") or has(q,"daily")) and a.dates:
        dim = next(iter(a.dates))
    if (has(q,"by") or has(q,"monthly") or has(q,"daily")) and not dim:
        return Answer("Use an existing category or date column after “by”.")
    high = bool(re.search(r"\b(maximum|max|largest|greatest|highest|top|most|best|biggest)\b",q))
    low = bool(re.search(r"\b(minimum|min|smallest|lowest|least|fewest|bottom)\b",q))
    avg = bool(re.search(r"\b(mean|average|avg)\b",q))
    op = ("mean" if avg else "median" if has(q,"median") else "count" if has(q,"count")
          else "sum" if re.search(r"\b(total|sum|how many|how much|sold|show|by|monthly|daily)\b",q)
          else None)
    if not (op or high or low) or (high and low):
        return unsupported
    if dim and (high or low or has(q,"by") or has(q,"monthly") or has(q,"daily")):
        key = by_dimension(a,dim)
        values = a.numbers[col].where(keep)
        frame = pd.DataFrame({"group":key,"amount":values}).dropna()
        if frame.empty:
            return Answer("No numeric records match this selection.")
        op = op or ("mean" if col in a.currency and "revenue" not in col else "sum")
        g = frame.groupby("group")["amount"].agg(op)
        if high or low or dim not in a.dates and dim!="__month__":
            g = g.sort_values(ascending=low)
        display = lambda v: f"{v:,}" if op=="count" else a.fmt(col,v)
        title = f"{'average' if op=='mean' else op} of {label(col)}"
        message = (f"{g.index[0]} has the {'lowest' if low else 'highest'} {title} at {display(g.iloc[0])}."
                   if high or low else f"{title.capitalize()} by {breakdowns(a)[dim]} across {len(g):,} groups.")
        if high and col=="sales_units" and op=="sum" and dim=="product_id":
            message = f"{g.index[0]} sold the most units ({display(g.iloc[0])})."
        return Answer(message+suffix, pd.DataFrame({"Group":g.index[:50],title:[display(v) for v in g.iloc[:50]]}))
    op = "max" if high else "min" if low else op
    s = a.numbers.loc[keep,col].dropna()
    if not len(s):
        return Answer("No numeric values are available for this selection.")
    val = s.agg(op)
    operation = {"mean":"Average","median":"Median","count":"Count","max":"Maximum","min":"Minimum","sum":"Total"}[op]
    result = f"{val:,}" if op=="count" else a.fmt(col,val)
    return Answer(f"{operation} of {label(col)} is {result} across {quantity(len(s), 'numeric record')}.{suffix}")
