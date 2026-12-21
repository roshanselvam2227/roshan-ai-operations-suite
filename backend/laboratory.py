"""Manual benchmarking. Retain legacy timed rubric and keep missing measurements blank."""

from engine import DB
from paths import PUBLIC
from dataclasses import asdict
import model_benchmark as bm
import benchmark_report
import warehouse_review as warehouse
from benchmark_questions import QUESTIONS


def compare(action="read", run=0, models=None, name="", repeated=False, model="", number=1, entry=None):
    try:
        study = warehouse.review()
    except (OSError, ValueError, KeyError, TypeError):
        # Keep user tests accessible if the published snapshot no longer matches.
        study = None
    if action == "review_report":
        return dict(file=warehouse.report(study))
    with bm.database(DB) as db:
        runs = bm.comparisons(db)
        if PUBLIC and action == "create" and len(runs) >= 10:
            raise ValueError("This session allows up to ten comparisons.")
        if run and run not in runs:
            raise ValueError("Select an existing comparison.")
        current = runs[run or next(iter(runs))]
        if action in ("create", "select"):
            if not models or len(models) > 10:
                raise ValueError("Choose between one and ten different model labels.")
            if action == "create":
                run = bm.create(db, name, repeated, models)
            else:
                bm.select_models(db, current, models)
            runs = bm.comparisons(db)
            current = runs[run or next(iter(runs))]
        if action in ("save", "remove"):
            if model not in current.models:
                raise ValueError("Select a model first.")
            if action == "save":
                if not entry:
                    raise ValueError("Enter an actual response.")
                bm.save(db, current, model, number, bm.Entry(**entry))
            else:
                bm.remove(db, current, model, number)
        r = bm.Results(current, bm.entries(db, current))
        matches = warehouse.exact_run(study,current,r.rows)
        if action == "report" and matches:
            return dict(file=warehouse.report(study))
        if action == "report":
            return dict(file=benchmark_report.report(r).decode())
        questions = [
            dict(**asdict(q), category=q.category, prompt=q.prompt, code=q.code) for q in QUESTIONS
        ]
        return dict(
            review=study, matchesReview=matches,
            run=asdict(current),
            runs=[asdict(v) for v in runs.values()],
            known=bm.known_models(db, current),
            questions=questions,
            guide=bm.GUIDE,
            formula=bm.FORMULA,
            weights=bm.WEIGHTS,
            levels=bm.LEVELS,
            speed=bm.SPEED_RULE,
            rule=bm.consistency_rule(current.repeated),
            coverage=list(r.coverage()),
            shared=len(r.shared),
            summary=r.summary,
            categories=r.categories,
            tips=r.recommendations(),
            entries=[
                dict(model=m, number=n, entry=asdict(e), scores=r.complete.get((m, n)))
                for (m, n), e in r.rows.items()
            ],
        )
