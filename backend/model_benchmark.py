"""Manual benchmarking. No model calls, example runs, synthetic results or default ratings."""
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
import json
import math
from pathlib import Path
import sqlite3
from statistics import fmean, median

from benchmark_questions import CATEGORIES, QUESTIONS, VERSION

from paths import DB as DB_PATH, PUBLIC
DEFAULTS = ("ChatGPT","Gemini","Claude")
WEIGHTS = {"Accuracy":40,"Clarity":15,"Consistency":15,"Usefulness":20,"Speed":10}
LEVELS = {
    "Accuracy": ("No points met","1 point met","2 points met","3 points met","All 4 points met"),
    "Clarity": ("Unreadable","Hard to follow","Understandable with effort","Clear with minor issues","Clear and concise"),
    "Consistency": ("Contradictory","Major conflict","Some conflict","Minor mismatch","Fully consistent"),
    "Usefulness": ("Unusable","Little practical value","Needs major edits","Needs minor edits","Ready to use"),
}
SPEED_RULE = ("Use elapsed seconds from sending the prompt to the final visible answer. "
              "Up to 5 seconds earns 4 points, up to 10 earns 3, up to 20 earns 2, "
              "up to 40 earns 1, and over 40 earns 0. These are fixed preferences for this test.")
GUIDE = (
    "Select precise model versions where possible. Keep the same mode, tools, instructions and internet connection. "
    "Turn off browsing, memory and extra tools where possible. Record differences in the notes.",
    "Start a fresh chat for each prompt. Copy only the prompt. Rotate the order of the models and use the first complete answer without edits or hints.",
    "Time every answer from sending to completion. Paste the response unchanged. Never estimate a missing time. "
    "Save incomplete entries as drafts until you have the missing evidence.",
    "Use the same evaluator and scoring guide throughout. If possible, have a colleague hide the model names during grading. "
    "Award an accuracy point only when the complete reference point is supported, allowing equivalent wording.",
    "Compare the same questions. Aim to complete all 20 for every model. Results reflect your ratings, connection and test conditions. "
    "Small differences may not hold on another run.",
)
FORMULA = ("For each question, divide each rating by 4, multiply by its percentage weight and add the five values. "
           "The result is out of 100. Overall scores are simple averages of the same completed questions for every selected model. "
           "Times are also reported separately as median seconds. Lower times are faster.")


def consistency_rule(repeated):
    if repeated:
        return ("Repeat the exact prompt in a second fresh chat for every model. Grade the first answer for accuracy, clarity and "
                "usefulness. Rate consistency by how well the two answers agree on facts, calculations and decisions. "
                "Ignore changes in wording. Use the mean of the two times for speed.")
    return ("Use one answer per model and question. Rate internal consistency by checking whether its facts, arithmetic "
            "and recommendation agree. This does not measure stability across repeated chats.")


def speed(seconds):
    return sum(seconds <= bound for bound in (5,10,20,40))


@dataclass(frozen=True)
class Entry:
    answer: str
    seconds: float | None = None
    accuracy: int | None = None
    clarity: int | None = None
    consistency: int | None = None
    usefulness: int | None = None
    repeat: str = ""
    repeat_seconds: float | None = None
    notes: str = ""

    @property
    def ratings(self):
        return (self.accuracy,self.clarity,self.consistency,self.usefulness)

    def validate(self, repeated):
        if not self.answer.strip():
            raise ValueError("Paste an actual response before saving.")
        if not repeated and (self.repeat or self.repeat_seconds is not None):
            raise ValueError("Create a repeated comparison to enter a second response.")
        if any(x is not None and (type(x) is not int or not 0<=x<=4) for x in self.ratings):
            raise ValueError("Each rating must be between 0 and 4.")
        for t in (self.seconds,self.repeat_seconds):
            if t is not None and (not math.isfinite(t) or t <= 0):
                raise ValueError("Enter a positive time in seconds or leave it blank for a draft.")

    def elapsed(self, repeated):
        if repeated:
            if not self.repeat.strip() or self.repeat_seconds is None or self.seconds is None:
                return None
            return (self.seconds+self.repeat_seconds)/2
        return self.seconds

    def scores(self, repeated):
        elapsed = self.elapsed(repeated)
        if not self.answer.strip() or elapsed is None or None in self.ratings:
            return None
        self.validate(repeated)
        values = dict(zip(WEIGHTS,(*self.ratings,speed(elapsed)),strict=True))
        return {**values,"Seconds":elapsed,
                "Overall":sum(values[k]*w for k,w in WEIGHTS.items())/4}


@dataclass(frozen=True)
class Comparison:
    id: int
    name: str
    repeated: bool
    models: tuple[str,...]


def model_names(names):
    unique = {}
    for name in names:
        name = " ".join(name.split())
        if not name or len(name)>80:
            raise ValueError("Use model labels of 1 to 80 characters.")
        if name.casefold() in unique:
            raise ValueError("Use distinct model labels, including a version if needed.")
        unique[name.casefold()] = name
    return tuple(unique.values())


@contextmanager
def connection(path):
    if PUBLIC:
        from public_demo import current
        with current.get().connection() as db:
            yield db
        return
    path.parent.mkdir(parents=True,exist_ok=True)
    db = sqlite3.connect(path,timeout=5)
    try:
        yield db
    finally:
        db.close()


@contextmanager
def database(path=DB_PATH):
    with connection(path) as db:
        with db:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("""CREATE TABLE IF NOT EXISTS comparisons (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL, version TEXT NOT NULL, repeated INTEGER NOT NULL,
                models TEXT NOT NULL, UNIQUE(version,name))""")
            db.execute("""CREATE TABLE IF NOT EXISTS entries (
                run INTEGER REFERENCES comparisons(id), model TEXT, question INTEGER, content TEXT NOT NULL,
                saved TEXT NOT NULL, PRIMARY KEY(run,model,question))""")
            if not comparisons(db):
                create(db,"Comparison 1",False,DEFAULTS)
            yield db


def comparisons(db):
    return {i: Comparison(i,n,bool(repeated),tuple(json.loads(models)))
            for i,n,repeated,models in db.execute(
                "SELECT id,name,repeated,models FROM comparisons WHERE version=? ORDER BY id DESC",(VERSION,))}


def create(db, name, repeated, names):
    name = name.strip()
    if not name or len(name)>80:
        raise ValueError("Name this comparison using up to 80 characters.")
    try:
        with db:
            return db.execute("INSERT INTO comparisons(name,version,repeated,models) VALUES(?,?,?,?)",
                       (name,VERSION,int(repeated),json.dumps(model_names(names)))).lastrowid
    except sqlite3.IntegrityError as exc:
        raise ValueError("This comparison name already exists. Use a different name.") from exc


def select_models(db, run, names):
    labels = {m.casefold():m for m in known_models(db,run)}
    selected = tuple(labels.get(n.casefold(),n) for n in model_names(names))
    with db:
        db.execute("UPDATE comparisons SET models=? WHERE id=?",(json.dumps(selected),run.id))


def known_models(db,run):
    saved = [r[0] for r in db.execute("SELECT DISTINCT model FROM entries WHERE run=? ORDER BY model",(run.id,))]
    return tuple(dict.fromkeys((*DEFAULTS,*run.models,*saved)))


def save(db,run,model,number,entry):
    if model not in run.models or number not in range(1,len(QUESTIONS)+1):
        raise ValueError("Select a model and question first.")
    entry.validate(run.repeated)
    stamp = datetime.now().astimezone().isoformat(timespec="seconds")
    with db:
        db.execute("""INSERT INTO entries(run,model,question,content,saved) VALUES(?,?,?,?,?)
                     ON CONFLICT(run,model,question) DO UPDATE SET content=excluded.content,saved=excluded.saved""",
                   (run.id,model,number,json.dumps(vars(entry),ensure_ascii=False),stamp))


def remove(db,run,model,number):
    with db:
        db.execute("DELETE FROM entries WHERE run=? AND model=? AND question=?",(run.id,model,number))


def entries(db,run):
    return {(model,n):Entry(**json.loads(content)) for model,n,content in db.execute(
            "SELECT model,question,content FROM entries WHERE run=?",(run.id,)) if model in run.models}


class Results:
    """Compare only the intersection of fully measured questions. Missing is never zero."""
    def __init__(self,run,rows):
        self.run = run
        self.rows = {key:e for key,e in rows.items() if key[0] in run.models}
        self.complete = {key:s for key,e in self.rows.items() if (s:=e.scores(run.repeated)) is not None}
        self.shared = tuple(q for q in QUESTIONS if run.models and
                            all((m,q.number) in self.complete for m in run.models))
        self.summary = self.means(self.shared)
        self.categories = {c:self.means([q for q in self.shared if q.category==c]) for c in CATEGORIES}

    def means(self,questions):
        if not questions:
            return {}
        result = {}
        for m in self.run.models:
            scores = [self.complete[m,q.number] for q in questions]
            result[m] = {k:(median if k=="Seconds" else fmean)(s[k] for s in scores)
                         for k in (*WEIGHTS,"Overall","Seconds")}
        return result

    def coverage(self):
        for m in self.run.models:
            done = sum(k[0]==m for k in self.complete)
            drafts = sum(k[0]==m for k in self.rows)-done
            yield (m,done,drafts,len(QUESTIONS)-done-drafts)

    def recommendations(self):
        if len(self.run.models)<2:
            return ["Select at least two models for a comparison. Individual results remain available."]
        if not self.shared:
            return ["Complete the same question for every selected model before comparing results."]
        total = len(self.shared)
        tips = []
        if total<len(QUESTIONS):
            tips.append(f"Preliminary results cover {total} of {len(QUESTIONS)} shared questions. "
                        "Finish the remaining questions before choosing a model.")
        for metric,advice in [
            ("Overall","Best weighted result"),
            ("Accuracy","For accuracy-sensitive work"),
            ("Usefulness","For practical recommendations"),
            ("Seconds","For quicker replies"),
        ]:
            values = {m:s[metric] for m,s in self.summary.items()}
            best = (min if metric=="Seconds" else max)(values.values())
            names = [m for m,v in values.items() if round(v,2)==round(best,2)]
            if metric=="Seconds":
                result = f"a median of {best:.2f} seconds"
            elif metric=="Overall":
                result = f"{best:.2f}/100"
            else:
                result = f"{best:.2f}/4 for {metric.lower()}"
            if len(names)>1:
                tips.append(f"{advice} — {', '.join(names)} tied at {result}.")
            else:
                tips.append(f"{advice} — {names[0]} led this sample with {result}.")
        if max(s["Accuracy"] for s in self.summary.values())<3:
            tips.append("No model averaged three correct points per question. Check all answers against the sources.")
        return tips
