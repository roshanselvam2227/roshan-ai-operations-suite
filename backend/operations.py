"""Local, read-only data model. Money is kept in integer sen until presentation."""
import csv
import io
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import NamedTuple

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


class Sale(NamedTuple):
    day: date
    product: str
    demand: int
    sold: int
    revenue: int


class Stock(NamedTuple):
    code: str
    name: str
    category: str
    available: int
    held: int
    incoming: int
    threshold: int
    safety: int
    lead: int
    target: int
    minimum: int
    multiple: int
    cost_sen: int
    supplier: str
    receipt: date | None
    bin_location: str

    @property
    def on_hand(self):
        return self.available + self.held

    @property
    def value_sen(self):
        return self.on_hand * self.cost_sen

    @property
    def low(self):
        return self.available < self.safety

    @property
    def excess(self):
        return self.available > self.target

    @property
    def reorder(self):
        return self.available + self.incoming <= self.threshold


@dataclass(frozen=True)
class Company:
    sales: tuple[Sale, ...]
    inventory: tuple[Stock, ...]
    as_of: date
    supplier_count: int

    @property
    def months(self):
        return sorted({s.day.replace(day=1) for s in self.sales})

    def for_period(self, month=None):
        return [s for s in self.sales if month is None or s.day.replace(day=1) == month]


class Totals(NamedTuple):
    revenue: int
    sold: int
    demand: int

    @property
    def fill(self):
        return 100 * self.sold / self.demand if self.demand else None

    @property
    def unmet(self):
        return self.demand - self.sold


def summarize(sales):
    revenue = sold = demand = 0
    for sale in sales:
        revenue += sale.revenue
        sold += sale.sold
        demand += sale.demand
    return Totals(revenue, sold, demand)


def group_totals(sales, key):
    groups = {}
    for sale in sales:
        groups.setdefault(key(sale), []).append(sale)
    return {k: summarize(groups[k]) for k in sorted(groups)}


def trend(sales):
    """Use calendar months across the full period and days within a month."""
    daily = sales[0].day.replace(day=1) == sales[-1].day.replace(day=1)
    return group_totals(sales, lambda s: s.day if daily else s.day.replace(day=1))


def export_csv(sales):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["period", "sales_revenue_myr", "sales_units", "demand_units",
                     "unmet_demand_units", "fill_rate_pct"])
    monthly = sales[0].day.replace(day=1) != sales[-1].day.replace(day=1)
    for day, t in trend(sales).items():
        writer.writerow([day.strftime("%Y-%m" if monthly else "%Y-%m-%d"),
                         f"{t.revenue/100:.2f}", t.sold, t.demand, t.unmet,
                         f"{t.fill:.2f}" if t.fill is not None else ""])
    return out.getvalue()


def category_revenue(company, sales):
    categories = {i.code: i.category for i in company.inventory}
    totals = group_totals(sales, lambda s: categories[s.product])
    return sorted(((name, t.revenue) for name, t in totals.items()),
                  key=lambda item: item[1], reverse=True)


def _read(folder, name):
    with (folder / (name + ".csv")).open(newline="", encoding="utf-8-sig") as src:
        reader = csv.DictReader(src, strict=True)
        headers = [h.strip().casefold() for h in reader.fieldnames or ()]
        if "" in headers or len(headers) != len(set(headers)):
            raise ValueError(f"Check for empty or duplicate headings in {name}.csv.")
        rows = list(reader)
    if not rows:
        raise ValueError(f"{name}.csv is empty.")
    if any(None in row or None in row.values() for row in rows):
        raise ValueError(f"Check the number of fields in {name}.csv.")
    return rows


def _index(folder, name):
    rows = _read(folder, name)
    result = {r['product_id']: r for r in rows}
    if len(result) != len(rows) or not all(result):
        raise ValueError(f"Check missing or duplicate product IDs in {name}.csv.")
    return result


def load_company(folder=DATA_DIR):
    products = _index(folder, "products")
    quotes = _index(folder, "suppliers")
    levels = _index(folder, "inventory")
    if not products.keys() == quotes.keys() == levels.keys():
        raise ValueError("Product IDs differ between products, inventory and suppliers.")
    snapshots = {date.fromisoformat(row['as_of_date']) for row in levels.values()}
    if len(snapshots) != 1:
        raise ValueError("Choose a single snapshot date in inventory.csv.")
    stock = []
    for code, row in levels.items():
        p, quote = products[code], quotes[code]
        cost = Decimal(quote["unit_cost_myr"]) * 100
        if not cost.is_finite() or cost <= 0 or int(cost) != cost:
            raise ValueError(f"Check the quoted cost for {code}.")
        delivery = row["expected_delivery_date"]
        item = Stock(code, p['product_name'], p['category'], int(row['available_units']),
                     int(row['quality_hold_units']), int(row['on_order_units']),
                     int(row['reorder_point_units']), int(row['safety_stock_units']),
                     int(quote['lead_time_days']), int(row['target_stock_units']),
                     int(quote['minimum_order_units']), int(quote['order_multiple_units']),
                     int(cost), quote['supplier_name'], date.fromisoformat(delivery) if delivery else None,
                     row['bin_location'])
        if (not 0 <= item.safety <= item.threshold <= item.target
                or min(item.lead, item.minimum, item.multiple) < 1
                or bool(item.incoming) != bool(item.receipt)):
            raise ValueError(f"Check stock thresholds, delivery dates and ordering terms for {code}.")
        if (item.available + item.held != int(row['on_hand_units'])
                or item.available + item.incoming != int(row["inventory_position_units"])
                or row["reorder_required"].strip().casefold() != ("yes" if item.reorder else "no")
                or min(item.available, item.held, item.incoming, item.lead) < 0):
            raise ValueError(f"Check the inventory quantities for {code}.")
        stock.append(item)
    history = []
    balances = {}
    for r in _read(folder, "daily_demand_sales"):
        day = date.fromisoformat(r['date'])
        code = r['product_id']
        if code not in products or (day, code) in balances:
            raise ValueError(f"Unknown or duplicate sales record for {code} on {day}.")
        opening, received, closing = (int(r[k]) for k in ("opening_stock_units","received_units","closing_stock_units"))
        balances[day, code] = opening, closing
        sold, demand = int(r['sales_units']), int(r['demand_units'])
        revenue = Decimal(r['sales_revenue_myr']) * 100
        if (not 0 <= sold <= demand or not revenue.is_finite() or revenue < 0 or revenue != int(revenue)
                or demand-sold != int(r["unmet_demand_units"])
                or min(opening, received, closing) < 0 or opening+received-sold != closing
                or revenue != Decimal(r['unit_price_myr']) * 100 * sold):
            raise ValueError(f"Check demand, quantity and revenue for {code} on {day}.")
        history.append(Sale(day, code, demand, sold, int(revenue)))
    history.sort()
    if len(history) != len(products) * ((history[-1].day - history[0].day).days + 1):
        raise ValueError("A product or date is missing from the daily sales file.")
    previous = {}
    for sale in history:
        opening, closing = balances[sale.day, sale.product]
        if sale.product in previous and opening != previous[sale.product]:
            raise ValueError(f"Check the opening balance for {sale.product} on {sale.day}.")
        previous[sale.product] = closing
    # These named movement columns bridge the gap in the supplied snapshot.
    last_day, snapshot = history[-1].day, next(iter(snapshots))
    if (last_day.month, last_day.day, snapshot.month) == (11, 30, 12) and last_day.year == snapshot.year:
        for code, row in levels.items():
            base, receipts, sold = (int(row[k]) for k in ("nov_30_closing_units","dec_receipts_units","dec_sales_units"))
            if (base != previous[code] or min(receipts, sold) < 0 or
                    base + receipts - sold != int(row["on_hand_units"])):
                raise ValueError(f"Check the December movements for {code} in inventory.csv.")
    return Company(tuple(history), tuple(stock), snapshot,
                   len({q['supplier_id'] for q in quotes.values()}))
