"""Cross-check the published backtest from the predictions and dated CSV, without the scoring helper."""
from datetime import date,timedelta
from pathlib import Path
import csv,json
import engine

def verify():
    with (engine.DATA/'daily_demand_sales.csv').open(encoding='utf-8-sig',newline='') as f:
        source={(date.fromisoformat(r['date']),r['product_id']):int(r['demand_units']) for r in csv.DictReader(f)}
    data=engine.inventory()
    plans,_=engine.calculate(engine.signature())
    forecast={p.item.code:p.demand for p in plans}
    assert len(source)==3660 and len(forecast)==20
    day=timedelta(days=1)
    items=[]
    for code,outlook in forecast.items():
        assert len(outlook.trials)==3
        for trial in outlook.trials:
            assert trial.start-trial.train_end==21*day
            assert len(trial.predicted)==30
            actual=[source[(trial.start+i*day,code)] for i in range(30)]
            assert tuple(actual)==trial.actual
            naive=[source[(trial.train_end-((trial.train_end-trial.start).days-i)%7*day,code)] for i in range(30)]
            assert tuple(naive)==trial.baseline
            p=sum(trial.predicted)
            actual_sum=sum(actual)
            items.append(dict(code=code,cutoff=str(trial.train_end),start=str(trial.start),end=str(trial.end),
                actual=actual_sum,estimate=p,absolute_error=abs(actual_sum-p),baseline_error=abs(actual_sum-sum(naive)),
                daily_error=sum(abs(a-b) for a,b in zip(actual,trial.predicted))))
    def stats(group):
        sums={k:sum(t[k] for t in group) for k in ('actual','estimate','absolute_error','baseline_error','daily_error')}
        return {**sums,'wape':100*sums['absolute_error']/sums['actual'],'baseline_wape':100*sums['baseline_error']/sums['actual'],
                'daily_wape':100*sums['daily_error']/sums['actual'],'mae':sums['daily_error']/(30*len(group))}
    combined=stats(items)
    for key in ('wape','baseline_wape','daily_wape','mae'):
        assert abs(combined[key]-data['quality'][key])<1e-8
    assert abs(100-combined['wape']-data['quality']['accuracy'])<1e-8
    periods={d:stats([r for r in items if r['start']==d]) for d in sorted(set(t['start'] for t in items))}
    by_code={c:stats([r for r in items if r['code']==c]) for c in forecast}
    better=sum(v['wape']<v['baseline_wape'] for v in by_code.values())
    out=dict(overall=combined,periods=periods,better_products=better,by_product=by_code,raw=items)
    path=Path(__file__).resolve().parents[1]/'test-results'/'forecast.json'
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(out,indent=2),encoding='utf8')
    print(combined)
    print(periods)
    print("Products beating the repeated week",better)
    print("Largest errors",sorted(((round(v['wape'],2),k) for k,v in by_code.items()),reverse=True)[:3])
