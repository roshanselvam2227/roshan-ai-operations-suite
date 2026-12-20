"""Local demand model and forward-only tests, using requested units, never sales."""
from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np

HORIZON = 30
FOLDS = 3
HALF_LIFE = 56
MIN_HISTORY = 42
DAY = timedelta(days=1)


def dates(start, count=HORIZON):
    return tuple(start + i * DAY for i in range(count))


def design(days):
    # Intercept, Saturday shift, month-end shift, and five weekday deviations.
    # Sunday is a closed day and is excluded from the fit.
    return np.asarray([[1, d.weekday() == 5, d.day > 24 and d.weekday() < 5,
                        *[d.weekday() == k for k in range(5)]] for d in days], dtype=float)


def predict(train_days, requests, future):
    """Fit independent ridge models in one solve (one column per product)."""
    if len(train_days) < MIN_HISTORY or train_days[-1] >= future[0]:
        raise ValueError("The model needs at least six weeks of earlier demand.")
    open_mask = np.array([d.weekday() != 6 for d in train_days])
    x = design(train_days)[open_mask]
    y = np.asarray(requests, dtype=float)[open_mask]
    age = np.arange(len(train_days) - 1, -1, -1)[open_mask]
    weights = np.exp2(-age / HALF_LIFE)
    xtw = x.T * weights
    # Leave the overall level and shorter Saturday schedule unpenalised.
    ridge = np.diag([0, 0, 6, 8, 8, 8, 8, 8])
    coefficients = np.linalg.solve(xtw @ x + ridge, xtw @ y)
    estimates = design(future) @ coefficients
    estimates[[d.weekday() == 6 for d in future]] = 0
    return np.rint(np.maximum(0, estimates)).astype(int)


@dataclass(frozen=True)
class Trial:
    train_end: date
    start: date
    actual: tuple[int, ...]
    predicted: tuple[int, ...]
    baseline: tuple[int, ...]

    @property
    def end(self):
        return self.start + (len(self.actual) - 1) * DAY


@dataclass(frozen=True)
class Outlook:
    history_start: date
    actual: tuple[int, ...]
    start: date
    predicted: tuple[int, ...]
    trials: tuple[Trial, ...]


class HistoryError(ValueError):
    """The reporting window is too short or inconsistent."""


def fit_company(company):
    """Mirror the real forecast's information gap in each rolling validation window."""
    codes = [s.code for s in company.inventory]
    first, last = company.sales[0].day, company.sales[-1].day
    gap = (company.as_of - last).days
    size = (last - first).days + 1
    if gap < 0 or size - gap - HORIZON * FOLDS < MIN_HISTORY:
        raise HistoryError("Check the snapshot and demand dates. Three tests need 90 days "
                         "plus the reporting gap and at least six weeks of training history.")
    days = dates(first, size)
    by_key = {(s.day, s.product): s.demand for s in company.sales}
    history = np.array([[by_key[d, c] for c in codes] for d in days])
    tests = {c: [] for c in codes}
    for remaining in range(FOLDS, 0, -1):
        start = size - remaining * HORIZON
        cutoff = start - gap
        targets = days[start:start+HORIZON]
        # Neither the reporting gap nor the test observations enter training.
        estimate = predict(days[:cutoff], history[:cutoff], targets)
        baseline = history[cutoff-7:cutoff][(gap + np.arange(HORIZON)) % 7]
        actual = history[start:start+HORIZON]
        for j, code in enumerate(codes):
            tests[code].append(Trial(days[cutoff-1], targets[0],
                                     tuple(actual[:, j].tolist()), tuple(estimate[:, j].tolist()),
                                     tuple(baseline[:, j].tolist())))
    start = company.as_of + DAY
    future = predict(days, history, dates(start))
    return {c: Outlook(first, tuple(history[:, j].tolist()), start, tuple(future[:, j].tolist()),
                       tuple(tests[c])) for j, c in enumerate(codes)}


def pct(error, actual):
    return 100 * error / actual if actual else None


@dataclass(frozen=True)
class Scores:
    observations: int
    actual: int
    predicted: int
    period_error: int
    naive_error: int
    daily_error: int

    @property
    def wape(self):
        return pct(self.period_error, self.actual)

    @property
    def accuracy(self):
        return 100 - self.wape if self.wape is not None else None

    @property
    def baseline_wape(self):
        return pct(self.naive_error, self.actual)

    @property
    def daily_wape(self):
        return pct(self.daily_error, self.actual)

    @property
    def mae(self):
        return self.daily_error / self.observations


def score(trials):
    """Sum absolute product errors before combining items. No offsetting misses."""
    n = actual = predicted = period = naive = daily = 0
    for test in trials:
        a, p = sum(test.actual), sum(test.predicted)
        n += len(test.actual)
        actual += a
        predicted += p
        period += abs(p - a)
        naive += abs(sum(test.baseline) - a)
        daily += sum(abs(x-y) for x, y in zip(test.actual, test.predicted, strict=True))
    return Scores(n, actual, predicted, period, naive, daily)


def combined(series):
    return tuple(map(sum, zip(*series, strict=True)))
