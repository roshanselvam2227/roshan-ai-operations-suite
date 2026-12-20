"""Run separately authored development and holdout cases against a disposable workspace."""
import json,os,sys,tempfile
from pathlib import Path
from collections import Counter

def run(name):
    import advisor
    root=Path(__file__).parent
    results=[]
    for line in (root/"questions"/(name+".txt")).read_text(encoding="utf-8-sig").splitlines():
        if not line or line.startswith("#"):continue
        intent,source,required,queries=line.split("|")
        for q in queries.split("~"):
            ctx={}
            chain=q.split(" >> ")
            for part in chain:
                r=advisor.ask(part,ctx)
                ctx=r["context"]
            message=" ".join([r["answer"],r["reason"],r["limit"]]).casefold()
            facts=str(r["facts"]).casefold()
            missing=[t for t in required.split("+") if t and (t[1:].casefold() not in facts if t.startswith("@") else t.casefold() not in message)]
            group="boundary" if intent in ("clarify","no_action","unsupported","unavailable") else "supported"
            ok=r["intent"]==intent and source in r["source"] and not missing and (r['state']=='answer')==(group=='supported')
            results.append(dict(question=q,group=group,expected=intent,intent=r["intent"],expected_source=source,
                         source=r["source"],required=required,missing=missing,answer=r["answer"],passed=ok))
            if not ok:print(q, r["intent"],r["source"],r["answer"][:110],missing)
    assert len(set(i["question"] for i in results))==len(results)
    for category in ("supported","boundary"):
        group=[r for r in results if r["group"]==category]
        print(name,category,sum(r["passed"] for r in group),"/",len(group))
    print(Counter(r["expected"] for r in results))
    out=root.parent/"test-results"
    out.mkdir(exist_ok=True,parents=True)
    (out/(name+".json")).write_text(json.dumps(results,indent=2,ensure_ascii=False),encoding="utf-8")
    return all(r["passed"] for r in results)
