"""Additional audit cases for Roshan's local question API. No writes or external models."""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parent
def run(tag,ask):
    output=[]
    for label,chain,*required in json.loads((ROOT/"questions/audit_questions.json").read_text(encoding='utf8')):
        turns=[]
        context={}
        for q in chain.split(' >> '):
            r=ask(q,context)
            context=r['context']
            turns.append(dict(question=q,**{k:r[k] for k in ('intent','answer','reason','source','limit','href','state')}))
        text=' '.join(turns[-1][k] for k in ('answer','reason','source','limit','href')).casefold()
        boundary=required==['?']
        ok=(r['state'] in ('unsupported','unavailable','clarify','no_action') if boundary else
            r['state']=='answer' and all(any(v.casefold() in text for v in term.split('|')) for term in required))
        output.append(dict(label=label,turns=turns,required=required,boundary=boundary,passed=ok))
        if not ok:print(label,r['intent'],r['answer'][:160])
    for v in (False,True):
        selected=[a for a in output if a['boundary']==v]
        print("boundary" if v else "supported",sum(a['passed'] for a in selected),"/",len(selected))
    path=ROOT.parent/'test-results'/('challenge-'+tag+'.json')
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    return all(a['passed'] for a in output)
