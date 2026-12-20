"""Shared local dependencies and read-only inventory adapter."""

from functools import lru_cache
from threading import RLock
from datetime import timedelta

from paths import DATA, LIBRARY, DB, WEB

import operations
import forecast as fc
import inventory_plan as ip

stock_lock = RLock()


def signature():
    return tuple((f.name, f.stat().st_mtime_ns, f.stat().st_size) for f in sorted(DATA.glob("*.csv")))


@lru_cache(1)
def read_company(version):
    return operations.load_company()


def company():
    return read_company(signature())


def overview():
    c = company()
    return dict(
        low=sum(i.low for i in c.inventory),
        count=len(c.inventory),
        date=c.as_of,
        start=c.sales[0].day,
        end=c.sales[-1].day,
        suppliers=c.supplier_count,
        units=sum(i.sold for i in c.sales),
        value=sum(i.value_sen for i in c.inventory) / 100,
        sales=sum(i.revenue for i in c.sales) / 100,
        monthly=[
            dict(month=month, sen=sum(s.revenue for s in records),
                 units=sum(s.sold for s in records))
            for month, records in sales_by_month(c.sales).items()
        ],
    )


def sales_by_month(sales):
    groups = {}
    for sale in sales:
        groups.setdefault(sale.day.strftime("%Y-%m"), []).append(sale)
    return dict(sorted(groups.items()))


def quality(trials):
    s = fc.score(trials)
    return {k: getattr(s, k) for k in ("accuracy", "wape", "baseline_wape", "daily_wape", "mae")}


@lru_cache(1)
def calculate(version):
    c = read_company(version)
    try:
        forecasts = fc.fit_company(c)
        plans = [ip.recommend(i, forecasts[i.code]) for i in c.inventory]
    except fc.HistoryError:
        return (
            [],
            "Demand history is too short for three tests. Check the snapshot and dates. Only current levels and reorder rules are available.",
        )
    return plans, ""


def inventory(codes=None):
    with stock_lock:
        version = signature()
        c = read_company(version)
        plans, warning = calculate(version)
    if codes is not None:
        selected = [p for p in plans if p.item.code in codes]
        if not selected or len(selected) != len(set(codes)):
            raise ValueError("Select products with a forecast and try again.")
        return dict(file=ip.report(selected).decode("utf-8-sig"))
    rows = []
    for index, i in enumerate(c.inventory):
        row = dict(
            **i._asdict(),
            low=i.low,
            excess=i.excess,
            due=i.reorder,
            value=i.value_sen / 100,
            on_hand=i.on_hand,
            status="Low stock" if i.low else "Excess" if i.excess else "In range",
            quantity=ip.order_size(i, i.available + i.incoming) if i.reorder else 0,
        )
        if plans:
            p = plans[index]
            f = p.demand
            total = sum(f.predicted)

            def series(start, values):
                return [(start + timedelta(days=j), int(v)) for j, v in enumerate(values)]

            row.update(
                request=p.request,
                position=p.position,
                quantity=p.quantity,
                arrival=p.arrival,
                risk=p.short_on,
                overdue=p.overdue,
                cost=p.cost_sen / 100,
                predicted=series(f.start, f.predicted),
                history=series(f.history_start, f.actual),
                quality=quality(f.trials),
                forecast=int(total),
                days=round(i.available * len(f.predicted) / total, 1) if total else None,
            )
        rows.append(row)
    return dict(
        items=rows,
        warning=warning,
        date=c.as_of,
        end=c.sales[-1].day,
        quality=quality(t for p in plans for t in p.demand.trials) if plans else None,
    )
