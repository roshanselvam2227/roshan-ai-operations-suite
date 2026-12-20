"""Stock rules from INV-01 and PUR-01. No order is placed by this module."""
import csv
from dataclasses import dataclass
from datetime import date, timedelta
import io

from forecast import DAY, Outlook, dates, score
from operations import Stock


def weekday_on_or_after(day):
    while day.weekday() > 4:
        day += DAY
    return day


def order_size(item, position):
    gap = max(item.target - position, item.minimum)
    return ((gap + item.multiple - 1) // item.multiple) * item.multiple


@dataclass(frozen=True)
class Plan:
    item: Stock
    demand: Outlook
    request: date | None
    position: int
    quantity: int
    arrival: date | None
    short_on: date | None
    overdue: bool

    @property
    def cost_sen(self):
        return self.quantity * self.item.cost_sen

    @property
    def action(self):
        if self.item.reorder:
            return "Request now"
        return "Plan ahead" if self.request else "Monitor"

    @property
    def status(self):
        return "Low stock" if self.item.low else "Excess" if self.item.excess else "In range"


def recommend(item, forecast):
    """Find just the next threshold crossing. Model each receipt exactly once."""
    today = forecast.start - DAY
    available, incoming = item.available, item.incoming
    overdue = bool(item.receipt and item.receipt <= today)
    request = today if item.reorder else None
    position = available + incoming
    balances = []
    for day, demand in zip(dates(forecast.start, len(forecast.predicted)), forecast.predicted):
        if day == item.receipt:
            available += incoming
            incoming = 0
        # INV-01 records lost demand, so stock cannot become negative.
        balances.append((day, demand > available))
        available = max(0, available-demand)
        if request is None and available + incoming <= item.threshold:
            request, position = day, available + incoming
    quantity, arrival = 0, None
    if request:
        quantity = order_size(item, position)
        # An end-of-day request goes to the buyer on the next working morning.
        confirm = weekday_on_or_after(request + DAY)
        arrival = weekday_on_or_after(confirm + timedelta(days=item.lead))
    short_on = next((d for d, shortage in balances if shortage and
                     (arrival is None or d < arrival)), None)
    return Plan(item, forecast, request, position, quantity, arrival, short_on, overdue)


def _money(sen):
    return f"{sen//100}.{sen%100:02d}"


def _percent(value):
    return "" if value is None else f"{value:.2f}"


def _text(value):
    # CSV text may later come from a user-edited product or supplier file.
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value


def report(plans):
    """An Excel-readable CSV, one row per product within the active selection."""
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow([
        "snapshot_date", "product_id", "product_name", "category", "bin", "stock_status",
        "on_hand_units", "quality_hold_units", "available_units", "on_order_units",
        "expected_delivery_date", "overdue", "inventory_position_units", "safety_stock_units",
        "reorder_point_units", "target_stock_units", "unit_cost_myr", "on_hand_value_myr",
        "supplier", "lead_time_days", "minimum_order_units", "order_multiple_units",
        "forecast_start", "forecast_end", "forecast_30d_units", "action", "request_date",
        "position_at_request_units", "next_order_units", "next_order_cost_myr",
        "estimated_receipt", "shortage_before_receipt", "demand_history_end",
        "test_start", "test_end", "test_30d_wape_pct", "test_30d_accuracy_pct",
        "baseline_30d_wape_pct", "test_daily_wape_pct", "test_daily_mae_units",
    ])
    for plan in plans:
        i, f = plan.item, plan.demand
        test = score(f.trials)
        writer.writerow([
            f.start-DAY, _text(i.code), _text(i.name), _text(i.category), _text(i.bin_location),
            plan.status, i.on_hand, i.held, i.available, i.incoming, i.receipt, plan.overdue,
            i.available+i.incoming, i.safety, i.threshold, i.target, _money(i.cost_sen),
            _money(i.value_sen), _text(i.supplier), i.lead, i.minimum, i.multiple, f.start,
            f.start + (len(f.predicted)-1)*DAY, sum(f.predicted), plan.action, plan.request,
            plan.position if plan.request else None, plan.quantity, _money(plan.cost_sen),
            plan.arrival, plan.short_on, f.history_start+(len(f.actual)-1)*DAY,
            f.trials[0].start, f.trials[-1].end, _percent(test.wape), _percent(test.accuracy),
            _percent(test.baseline_wape), _percent(test.daily_wape), f"{test.mae:.2f}",
        ])
    return out.getvalue().encode("utf-8-sig")
