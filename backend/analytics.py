"""In-memory spreadsheet previews and immutable scoped analyses."""

from engine import DATA
from paths import PUBLIC
from public_demo import current
from dataclasses import dataclass
from datetime import datetime
from html import escape
from secrets import token_urlsafe
from threading import RLock
from time import monotonic
import json
import re
import pandas as pd
import analyst_data as ad
import analyst_report as ar
import analyst_questions as aq

cache = {}
lock = RLock()
samples = list(ad.SAMPLES)


@dataclass
class Sheet:
    name: str
    data: bytes
    sample: str
    raw: pd.DataFrame
    sheets: list
    sheet: str


def memory(obj=None, token=""):
    with lock:
        now = monotonic()
        owner = current.get().owner if PUBLIC else None
        for k, (t, _, _) in list(cache.items()):
            if now - t > 1800:
                del cache[k]
        if token:
            if token not in cache or cache[token][2] != owner:
                raise ValueError("This table expired. Open the sample again.")
            obj = cache.pop(token)[1]
        else:
            token = token_urlsafe(24)
        cache[token] = (now, obj, owner)
        while len(cache) > 12:
            del cache[next(iter(cache))]
        return token


def get(token, kind):
    with lock:
        if not token or token not in cache or (PUBLIC and cache[token][2] != current.get().owner):
            raise ValueError("Reopen the file or sample to continue.")
        obj = cache[memory(token=token)][1]
        if not isinstance(obj, kind):
            raise ValueError("Open this table and run its analysis again.")
        return obj


def table(df, limit=100):
    if df is None:
        return None
    d = json.loads(df.head(limit).to_json(orient="split", index=False, date_format="iso"))
    return dict(cols=d["columns"], rows=d["data"], count=len(df))


def preview(name="", data=None, sample="", token="", sheet=""):
    if sample:
        if sample not in ad.SAMPLES:
            raise ValueError("Choose a sample from the list.")
        name = ad.SAMPLES[sample]
        data = (DATA / name).read_bytes()
    if token:
        old = get(token, Sheet)
        name, data, sample = old.name, old.data, old.sample
    sheets = list(ad.sheet_names(data)) if name.lower().endswith((".xls", ".xlsx", ".xlsb")) else []
    if sheet and sheet not in sheets:
        raise ValueError("Select a worksheet from this file.")
    sheet = sheet or (sheets[0] if sheets else "")
    raw = ad.read_file(name, data, sheet or None)
    if sample == "Demand & sales" and "product_id" in raw:
        products = pd.read_csv(DATA / "products.csv", dtype=str)
        if {"product_id", "category"} <= set(products):
            raw["category"] = raw.product_id.map(products.set_index("product_id").category)
    filters = {
        col: sorted(raw[col].dropna().unique().tolist())
        for col in raw
        if 1 < raw[col].nunique() <= 200
        and not raw[col].str.fullmatch(r"[-+]?\d+(\.\d+)?").fillna(True).all()
        and not raw[col].str.match(r"^\d{4}[-/]").fillna(True).all()
    }
    dates = [
        k
        for k in raw
        if raw[k].dropna().str.match(r"^(?:\d{4}[-/]\d\d?[-/]\d\d?|\d\d?[-/]\d\d?[-/]\d{4})").mean()
        >= 0.8
    ]
    return dict(
        token=memory(Sheet(name, data, sample, raw, sheets, sheet)),
        name=name,
        sample=sample,
        sheets=sheets,
        sheet=sheet,
        filters=filters,
        dates=dates,
        preview=table(raw, 8),
    )


def analyse(token, field="", value="", date="", start="", end=""):
    s = get(token, Sheet)
    df = s.raw
    scope = [s.name] + ([s.sheet] if s.sheet else [])
    if field and value:
        if field not in df:
            raise ValueError("Select a column from the current table.")
        df = df.loc[df[field] == value]
        scope.append(field + " = " + value)
    if start or end:
        if date not in df or (start and end and start > end):
            raise ValueError("Choose a date column and put the earlier date first.")
        iso = df[date].str.match(r"^\d{4}[-/]").fillna(False)
        dates = pd.to_datetime(df[date].where(iso), errors="coerce", format="mixed")
        dates = dates.where(
            iso, pd.to_datetime(df[date].where(~iso), dayfirst=True, errors="coerce", format="mixed")
        )
        if start:
            df = df[dates >= pd.Timestamp(start)]
        if end:
            df = df[dates.loc[df.index] < pd.Timestamp(end) + pd.Timedelta(days=1)]
        scope.append(date + " " + (start or "first") + " to " + (end or "last"))
    if df.empty:
        raise ValueError("No rows match. Widen the dates or clear the filter.")
    a = ad.analyse(df, s.sample)
    findings = ad.insights(a)
    advice = (
        "Review flagged records against the source before changing any values."
        if len(a.flags) or a.duplicates.sum() or a.missing.sum()
        else "Check the leading groups and compare another period before acting."
    )
    names = {c.lower().strip().replace(" ", "_"): c for c in a.numbers}
    for rev, cost in [
        ("revenue", "cost"),
        ("sales", "cost"),
        ("total_revenue", "total_cost"),
        ("sales_revenue_myr", "total_cost_myr"),
    ]:
        if rev in names and cost in names:
            r, c = names[rev], names[cost]
            if a.currency.get(r) == a.currency.get(c):
                diff = (a.numbers[r] - a.numbers[c]).dropna()
                if len(diff):
                    findings.append(
                        (
                            "Revenue less cost",
                            f"{a.fmt(r, diff.sum())} across {len(diff)} complete rows. Treat as profit only if the columns contain total revenue and all related costs in the same units.",
                        )
                    )
            break
    source = " · ".join(scope)
    return dict(
        token=memory((a, source, advice, findings)),
        source=source,
        count=len(df),
        kpis=ad.kpis(a),
        stats=table(ad.statistics(a)),
        insights=findings,
        missing=int(a.missing.sum()),
        duplicates=int(a.duplicates.sum()),
        dup_rows=table(df[a.duplicates]),
        flags=table(a.flags, 500),
        checks=[[k, int(v), a.invalid.get(k, 0)] for k, v in a.missing.items()],
        method=ar.method(a),
        examples=aq.examples(a),
        advice=advice,
        metric=a.metric,
        group=ad.default_group(a),
        dimensions=ad.breakdowns(a),
        metrics={k: ad.label(k) for k in a.numbers},
        tested=len(a.tested),
        aggregate="mean" if s.sample in ("Products", "Suppliers") else "sum",
    )


def chart(token, metric, group, agg):
    a, *_ = get(token, tuple)
    if (
        (metric and metric not in a.numbers)
        or (group not in ad.breakdowns(a) and not (group == "__hist__" and metric))
        or agg not in ("mean", "sum", "min", "max")
    ):
        raise ValueError("Choose a valid measurement and grouping.")
    if group == "__hist__" and metric:
        result = pd.cut(a.numbers[metric].dropna(), bins=10).value_counts(sort=False)
    else:
        result = ad.grouped(a, metric or None, group, agg)
    return dict(
        points=[[str(k), float(v)] for k, v in result.iloc[:500].items()],
        count=len(result),
        unit="" if group == "__hist__" else a.currency.get(metric, "").strip(),
    )


def ask(token, question, context=None):
    a, _, advice, findings = get(token, tuple)
    q = question.strip().lower().rstrip("?")
    if not q:
        raise ValueError("Type a question first.")
    from reasoning import selected_sales
    interpreted = selected_sales(a, question, context)
    if interpreted:
        rows = interpreted["facts"]
        return dict(message=" ".join(v for v in (interpreted["answer"],interpreted["limit"]) if v),
                    context=interpreted["context"], table=dict(cols=["Period or product","Value"], rows=rows,count=len(rows)) if len(rows)>1 else None)
    if q.startswith("why") or re.search("investigate|business problems|recommend", q):
        return dict(
            message="This table alone cannot establish a cause. "
            + " ".join(v for _, v in findings)
            + " "
            + advice,
            table=None,
        )
    if q == "which month performed best" and a.dates and a.metric:
        v = ad.grouped(a, a.metric, "__month__", "sum")
        if len(v):
            return dict(
                message=f"{v.idxmax()} had the largest total for {ad.label(a.metric)} at {a.fmt(a.metric, v.max())}.",
                table=None,
            )
    q = re.sub(r"is selling the most", "sold the most", q)
    response = aq.answer(a, q)
    return dict(message=response.message, table=table(response.rows))


def report(token):
    a, source, advice, findings = get(token, tuple)
    extra = (
        "<h2>Next steps and limitations</h2><p>"
        + escape(advice)
        + " Trends alone cannot establish causes. Check units and incomplete periods.</p>"
    )
    extra += "".join("<p>" + escape(v) + "</p>" for k, v in findings if k == "Revenue less cost")
    extra += "<p>Prepared " + datetime.now().astimezone().isoformat(timespec="minutes") + "</p>"
    return dict(
        file=ar.report(a, source)
        .decode()
        .replace("<footer>", extra + "<footer>")
        .replace("the full table or selected worksheet", "the selected records")
    )
