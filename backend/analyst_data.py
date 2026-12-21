"""Read spreadsheet values in memory, profile each field and flag unusual numbers."""
import csv
from dataclasses import dataclass
from decimal import Decimal, localcontext, ROUND_HALF_UP
from io import BytesIO, StringIO
from pathlib import Path
import re
from zipfile import ZipFile, BadZipFile

import numpy as np
import pandas as pd
from python_calamine import CalamineWorkbook, CalamineError


SAMPLES = {"Demand & sales": "daily_demand_sales.csv", "Inventory": "inventory.csv",
           "Products": "products.csv", "Suppliers": "suppliers.csv"}
MAX_BYTES = 10 * 1024**2
MAX_CELLS = 500_000
MIN_SAMPLE = 8
FLAG_FIELDS = ["Record", "Column", "Value", "Median", "Anomaly score"]
NA = {"", "n/a", "null", "#n/a", "nan"}
NAMES = {"sales_revenue_myr":"Revenue", "sales_units":"Units sold", "demand_units":"Demand",
         "on_hand_units":"Stock on hand", "product_id":"Product ID", "unit_cost_myr":"Unit cost",
         "list_price_myr":"List price", "unit_price_myr":"Unit price", "supplier_id":"Supplier ID",
         "lead_time_days":"Lead time (days)", "unmet_demand_units":"Unmet demand"}


def quantity(count, noun):
    return f"{count:,} {noun}{'' if count == 1 else 's'}"


def label(col):
    if col in NAMES:
        return NAMES[col]
    text = str(col).replace("_"," ").strip()
    return text[:1].upper()+text[1:]


def _book(data):
    if len(data)>MAX_BYTES:
        raise ValueError("Choose a workbook no larger than 10 MB.")
    if data.startswith(b"PK"):
        try:
            with ZipFile(BytesIO(data)) as archive:
                if sum(i.file_size for i in archive.infolist())>64*1024**2:
                    raise ValueError("This workbook expands beyond 64 MB. Export one sheet as CSV.")
        except BadZipFile as exc:
            raise ValueError("This is not a readable Excel file.") from exc
    try:
        return CalamineWorkbook.from_filelike(BytesIO(data))
    except (CalamineError, OSError, ValueError) as exc:
        raise ValueError("Choose an unencrypted Excel workbook with readable worksheets.") from exc


def sheet_names(data):
    book = _book(data)
    try:
        names = list(book.sheet_names)
        if not names:
            raise ValueError("This workbook has no worksheets.")
        return names
    finally:
        book.close()


def _csv_rows(data):
    try:
        text = data.decode("utf-16" if data.startswith((b"\xff\xfe",b"\xfe\xff")) else "utf-8-sig")
    except UnicodeError:
        text = data.decode("cp1252")
    if "\x00" in text:
        raise ValueError("This file contains binary data. Save as a UTF-8 CSV or an Excel workbook.")
    try:
        delim = csv.Sniffer().sniff(text[:8192], delimiters=",;\t|").delimiter
    except csv.Error:
        delim = max([",",";","\t","|"], key=(text.splitlines() or [""])[0].count)
    try:
        records = []
        for r in csv.reader(StringIO(text,newline=""), delimiter=delim, strict=True):
            if not r:
                continue
            if records and len(r) != len(records[0]):
                raise ValueError(f"Record {len(records)} has a different number of fields from the header.")
            if (len(records)+1)*len(r)>MAX_CELLS:
                raise ValueError("Choose a table of at most 500,000 cells.")
            records.append(r)
        return records
    except csv.Error as exc:
        raise ValueError("Check the CSV quotes, field lengths and delimiters.") from exc


def _text(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


def read_file(name, data, sheet=None):
    if not data or len(data)>MAX_BYTES:
        raise ValueError("Choose a non-empty file up to 10 MB.")
    suffix = Path(name).suffix.lower()
    if suffix == ".csv":
        rows = _csv_rows(data)
    elif suffix in {".xls",".xlsx",".xlsb"}:
        book = _book(data)
        try:
            page = book.get_sheet_by_name(sheet) if sheet else book.get_sheet_by_index(0)
            if page.height*page.width>MAX_CELLS:
                raise ValueError("Choose a worksheet of at most 500,000 cells.")
            rows = page.to_python()
        except (CalamineError, IndexError, KeyError) as exc:
            raise ValueError("This worksheet could not be read. Try another sheet.") from exc
        finally:
            book.close()
    else:
        raise ValueError("Choose a CSV, XLSX, XLS or XLSB file.")
    if len(rows)<2:
        raise ValueError("The first row needs column names and at least one data row must follow.")
    headers = [_text(x) for x in rows[0]]
    if not all(headers) or len({h.casefold() for h in headers})!=len(headers):
        raise ValueError("Provide a unique, non-empty heading for every column in the first row.")
    if len(headers)>150 or any(len(h)>160 for h in headers):
        raise ValueError("Use up to 150 columns with headings of at most 160 characters.")
    def cell(v):
        s = _text(v)
        return None if s.casefold() in NA else s
    return pd.DataFrame([[cell(v) for v in row] for row in rows[1:]], columns=headers,
                        index=pd.RangeIndex(1,len(rows),name="Record"),dtype="string")


@dataclass
class Analysis:
    raw: pd.DataFrame
    numbers: pd.DataFrame
    dates: dict
    currency: dict
    invalid: dict
    flags: pd.DataFrame
    tested: tuple
    duplicates: pd.Series
    missing: pd.Series
    sample: str

    @property
    def dimensions(self):
        return [c for c in self.raw if c not in self.numbers]

    @property
    def metric(self):
        preferred = ["sales_revenue_myr","on_hand_units","list_price_myr","unit_cost_myr",
                     "Revenue","Sales","Amount","Total","Profit","Quantity"]
        by_name = {c.casefold():c for c in self.numbers}
        return next((by_name[k.casefold()] for k in preferred if k.casefold() in by_name),
                    next(iter(self.numbers),None))

    def fmt(self, col, value):
        if pd.isna(value):
            return "—"
        prefix = self.currency.get(col,"")
        if prefix:
            # Suppress floating point noise around half a sen before rounding.
            with localcontext() as ctx:
                ctx.rounding = ROUND_HALF_UP
                return f"{prefix}{Decimal(str(round(float(value), 10))):,.2f}"
        if float(value).is_integer():
            return f"{value:,.0f}"
        return f"{value:,.4f}".rstrip("0").rstrip(".")


def _numeric(series, name):
    # Preserve identifiers and leading zero codes as categories.
    if (re.search(r"(^|[\W_])(id|code|sku|phone|postcode|zip|year|serial|barcode|account)([\W_]|$)",
                  name,re.I) or series.str.fullmatch(r"0\d+").fillna(False).any()):
        return None, ""
    values = series.str.replace(r"^\((.+)\)$",r"-\1",regex=True)
    marks = values.str.extract(r"(?i)^-?\s*(MYR|RM|USD|EUR|\$|£|€)",expand=False).dropna().str.upper()
    marks = marks.replace({"MYR":"RM","USD":"$","EUR":"€"})
    if marks.nunique()>1:
        return None, ""
    prefix = marks.iloc[0] if len(marks) else ""
    if not prefix and re.search(r"\b(?:MYR|RM)\b",name.replace("_"," "),re.I):
        prefix = "RM"
    values = values.str.replace(r"(?i)^(-?)\s*(?:MYR|RM|USD|EUR|\$|£|€)\s*",r"\1",regex=True)
    grouping = values.str.fullmatch(r"[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?").fillna(False)
    values = values.where(~grouping,values.str.replace(",","",regex=False))
    parsed = pd.to_numeric(values,errors="coerce").astype("float64")
    parsed = parsed.where(np.isfinite(parsed))
    overflow = parsed.isna() & values.str.fullmatch(r"(?i)[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[+-]?inf(?:inity)?").fillna(False)
    if overflow.any() or (parsed.abs()>1e100).any():
        raise ValueError("A numeric value is too large for reliable totals. Check the units and exponents.")
    if parsed.count()<max(1, .8*series.count()):
        return None, ""
    return parsed, (prefix+" " if prefix in {"RM"} else prefix)


def detect(numbers, products=None):
    """Fit a seeded isolation forest per measurement with an additional IQR guard."""
    flags, tested = [], []
    for col, values in numbers.items():
        valid = values.dropna()
        if len(valid)<MIN_SAMPLE or valid.nunique()<2:
            continue
        if products is not None:
            # The sales example is a mix of very different products. Compare each
            # product to its own past. A non-delivery day is not a small delivery.
            if col in {"received_units", "unmet_demand_units"}:
                valid = valid[valid>0]
            groups = valid.groupby(products)
            valid = valid[groups.transform("size").ge(MIN_SAMPLE)]
            if len(valid)<MIN_SAMPLE:
                continue
            groups = valid.groupby(products)
            q1, middle, q3 = [groups.transform("quantile",q) for q in (.25,.50,.75)]
        else:
            q1, med, q3 = valid.quantile([.25,.50,.75])
            middle = pd.Series(med,index=valid.index)
        iqr = q3-q1
        outside = (valid < q1-1.5*iqr) | (valid > q3+1.5*iqr)
        spread = pd.Series(iqr,index=valid.index)
        scale = spread.where(spread.gt(0),middle.abs().clip(lower=1))
        scaled = ((valid-middle)/scale).to_numpy().reshape(-1,1)
        if np.ptp(scaled)==0:
            continue
        from sklearn.ensemble import IsolationForest
        forest = IsolationForest(n_estimators=80,max_samples=min(len(valid),256),
                                 random_state=42,contamination="auto",n_jobs=1)
        forest.fit(scaled)
        scores = -forest.score_samples(scaled)
        tested.append(col)
        for j in np.flatnonzero(outside.to_numpy() & (scores > -forest.offset_)):
            flags.append([int(valid.index[j]),col,float(valid.iloc[j]),float(middle.iloc[j]),round(scores[j],4)])
    return (pd.DataFrame(flags,columns=FLAG_FIELDS).sort_values("Anomaly score",ascending=False,
            kind="stable").reset_index(drop=True),tuple(tested))


def analyse(raw, sample=""):
    nums, money, dates, invalid = {}, {}, {}, {}
    for col in raw:
        s = raw[col]
        if not s.count():
            continue
        nonempty = s.dropna()
        looks_date = nonempty.str.match(r"^(?:\d{4}[-/]\d\d?[-/]\d\d?|\d\d?[/-]\d\d?[/-]\d{4})").mean()
        if looks_date>=.8:
            # An invalid row must never turn other ISO dates into year-day-month.
            iso = s.str.match(r"^\d{4}[-/]").fillna(False)
            parsed = pd.to_datetime(s.where(iso), format="mixed", dayfirst=False, errors="coerce")
            if not iso.all():
                other = pd.to_datetime(s.where(~iso), format="mixed", dayfirst=True, errors="coerce")
                parsed = parsed.where(iso, other)
            if parsed.count()>=.8*s.count() and pd.api.types.is_datetime64_any_dtype(parsed):
                dates[col] = parsed
                invalid[col] = int(s.count()-parsed.count())
                continue
        n, symbol = _numeric(s,col)
        if n is not None:
            nums[col] = n
            invalid[col] = int(s.count()-n.count())
            if symbol:
                money[col] = symbol
    numbers = pd.DataFrame(nums,index=raw.index)
    products = raw.get("product_id") if sample=="Demand & sales" else None
    flags, tested = detect(numbers,products)
    return Analysis(raw,numbers,dates,money,invalid,flags,tested,raw.duplicated(),
                    raw.isna().sum(),sample)


def statistics(a):
    rows = []
    for col,s in a.numbers.items():
        row = {"Column":col,"Valid":f"{s.count():,}"}
        for key,value in (("Total",s.sum()),("Average",s.mean()),("Median",s.median()),
                          ("Minimum",s.min()),("Maximum",s.max())):
            row[key] = a.fmt(col,value)
        rows.append(row)
    return pd.DataFrame(rows)


def by_dimension(a, dim):
    if dim == "__month__":
        return next(iter(a.dates.values())).dt.strftime("%Y-%m")
    if dim == "__record__":
        return pd.Series(a.raw.index,index=a.raw.index).astype(str)
    if dim in a.dates:
        return a.raw[dim].where(a.dates[dim].notna())
    return a.raw[dim]


def grouped(a, metric, dimension, agg):
    values = (a.numbers[metric] if metric is not None
              else pd.Series(1,index=a.raw.index))
    table = pd.DataFrame({"group":by_dimension(a,dimension),"value":values}).dropna()
    result = table.groupby("group",sort=False)["value"].agg(agg)
    if dimension=="__month__":
        return result.sort_index()
    if dimension in a.dates:
        ordered = a.raw.loc[a.dates[dimension].dropna().sort_values().index, dimension].dropna().unique()
        return result.reindex(ordered).dropna()
    if dimension=="__record__":
        return result
    return result.sort_values(ascending=False,kind="stable")


def breakdowns(a):
    choices = {}
    if a.dates:
        choices["__month__"]="Month"
    for key in a.dimensions:
        if a.raw[key].nunique():
            choices[key] = label(key)
    choices["__record__"]="Record number"
    return choices


def default_group(a):
    cols = breakdowns(a)
    preferred = ["__month__","category","supplier_name","region","department","product","product_id"]
    # Use a product or warehouse location rather than the date of a single stock snapshot.
    for name in preferred:
        for col in cols:
            if col.lower()==name and by_dimension(a,col).nunique()>1:
                return col
    return next((k for k in cols if 1<by_dimension(a,k).nunique()<=100),"__record__")


def kpis(a):
    n = a.numbers
    if a.sample=="Demand & sales" and {"sales_units","sales_revenue_myr","demand_units"}<=set(n):
        sold, wanted = n.sales_units.sum(), n.demand_units.sum()
        return [("Total revenue",a.fmt("sales_revenue_myr",n.sales_revenue_myr.sum())),
                ("Units sold",f"{sold:,.0f}"),("Demand fill rate",f"{100*sold/wanted:.2f}%" if wanted else "—"),
                ("Unmet demand",f"{wanted-sold:,.0f}")]
    if a.sample=="Inventory" and {"on_hand_units","available_units","on_order_units","reorder_point_units"}<=set(n):
        return [("On hand",f"{n.on_hand_units.sum():,.0f}"),("Available",f"{n.available_units.sum():,.0f}"),
                ("On order",f"{n.on_order_units.sum():,.0f}"),
                ("Reorder now",str(int(((n.available_units+n.on_order_units)<=n.reorder_point_units).sum())))]
    if a.sample=="Products" and "list_price_myr" in n and "category" in a.raw:
        return [("Products",str(len(a.raw))),("Categories",str(a.raw.category.nunique())),
                ("Average list price",a.fmt("list_price_myr",n.list_price_myr.mean())),
                ("Highest list price",a.fmt("list_price_myr",n.list_price_myr.max()))]
    if a.sample=="Suppliers" and {"lead_time_days","unit_cost_myr"}<=set(n) and "supplier_id" in a.raw:
        return [("Suppliers",str(a.raw.supplier_id.nunique())),("Product quotes",str(len(a.raw))),
                ("Avg. lead time",f"{n.lead_time_days.mean():.1f} days"),
                ("Average cost",a.fmt("unit_cost_myr",n.unit_cost_myr.mean()))]
    col = a.metric
    if col:
        s = n[col]
        return [("Total",a.fmt(col,s.sum())),("Average",a.fmt(col,s.mean())),
                ("Median",a.fmt(col,s.median())),("Maximum",a.fmt(col,s.max()))]
    return [("Records",str(len(a.raw))),("Columns",str(len(a.raw.columns))),
            ("Missing cells",str(a.missing.sum())),("Duplicate rows",str(a.duplicates.sum()))]


def insights(a):
    """Every statement refers to an observed value, with no invented causes."""
    result = []
    metric, dim = a.metric, default_group(a)
    if metric is not None:
        s = a.numbers[metric]
        measure = label(metric)
        avg = a.sample in {"Products","Suppliers"}
        agg = "mean" if avg else "sum"
        if dim!="__record__":
            totals = grouped(a,metric,dim,agg)
            if len(totals)>1:
                winner = totals.idxmax()
                when = pd.Period(winner,freq="M").strftime("%B %Y") if dim=="__month__" else str(winner)
                result.append((("Peak month" if dim=="__month__" else "Top group"),
                    f"{when} led on {'average' if avg else 'total'} {measure.lower()} at {a.fmt(metric,totals.max())}."))
                if dim=="__month__":
                    last, prior = totals.iloc[-1], totals.iloc[-2]
                    delta = last-prior
                    change = f"{abs(delta/prior)*100:.1f}%" if prior>0 else a.fmt(metric,abs(delta))
                    movement = ("rose by " if delta>0 else "fell by ")+change if delta else "was unchanged"
                    periods = [pd.Period(k,freq="M").strftime("%b %Y") for k in totals.index[-2:]]
                    result.append(("Latest comparison",f"{measure} {movement} from {periods[0]} to {periods[1]}."))
        if a.sample=="Demand & sales" and "product_id" in a.raw and s.sum()>0:
            top = grouped(a,metric,"product_id","sum")
            result.append(("Leading product",f"{top.idxmax()} accounted for {100*top.max()/s.sum():.1f}% of revenue ({a.fmt(metric,top.max())})."))
        if a.sample=="Inventory" and "quality_hold_units" in a.numbers:
            held = a.numbers.quality_hold_units
            result.append(("Quality holds",f"{held.sum():,.0f} units are held across {(held>0).sum()} products."))
            if "expected_delivery_date" in a.raw and "on_order_units" in a.numbers:
                empty = a.raw.expected_delivery_date.isna()
                count = int((empty & a.numbers.on_order_units.eq(0)).sum())
                result.append(("Delivery records",f"{count} blank delivery dates belong to products with no open order."))
        if len(result)<3:
            result.append(("Highest observation",f"Record {s.idxmax():,} has the highest {measure.lower()} at {a.fmt(metric,s.max())}."))
        if len(result)<3:
            result.append(("Typical value",f"The median {measure.lower()} is {a.fmt(metric,s.median())} across {s.count():,} numeric entries."))
    else:
        usable = [k for k in a.raw if a.raw[k].count()]
        if usable:
            key = min(usable,key=lambda k:a.raw[k].nunique())
            counts = a.raw[key].value_counts()
            result.append(("Most common entry",f"{counts.index[0]} appears {counts.iloc[0]:,} times in {key}."))
    if len(result)<3:
        result.append(("Completeness",f"{int((~a.raw.isna().any(axis=1)).sum()):,} of {len(a.raw):,} records have no missing fields."))
    if len(result)<3:
        result.append(("Distinct records",f"{len(a.raw)-int(a.duplicates.sum()):,} rows remain if exact repeats are counted once."))
    return result
