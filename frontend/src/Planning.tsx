import {useState,useRef,useEffect} from 'react'
import {Truck, ShieldCheck, PackageOpen, ClipboardList, Info, ArrowRight} from 'lucide-react'
import {MapView} from './Home'
import {type Data, day, num, money, outlook} from './lib'
import {Modal, Tabs} from './ui'

const terms=[
 ['Available','On the shelf and free to ship. Subtract quality holds from the physical count.'],
 ['Quality hold','Counted goods waiting for clearance. They cannot ship.'],
 ['Incoming','A confirmed order still on its way. Check it on arrival before adding it to available stock.'],
 ['Safety stock','Extra units kept in case demand rises or a delivery is late.'],
 ['Low stock','Available stock is below the safety level right now.'],
 ['Demand forecast','An estimate of what customers may need, using recorded demand.'],
 ['Shortage risk','Expected demand may exceed available units before replenishment.'],
 ['Reorder point','When available plus open orders reaches this level or lower, review a purchase.'],
 ['Order now','A suggested request based on the reorder point. A manager must approve the purchase.']
]
export function StockHelp(){
 const [open,set]=useState(false)
 return <><button onClick={()=>set(true)}><Info size={16}/>Stock terms</button>
 {open&&<Modal title="Stock in plain English" close={()=>set(false)}>
 <div className="row"><PackageOpen/> On hand <span>−</span> <ShieldCheck/> On hold <span>=</span> Available</div>
 {terms.map(([t,desc])=><div key={t}><b>{t}</b><p>{desc}</p></div>)}</Modal>}</>
}

export function Timeline({p,date}:{p:Data;date:string}){
 const [i,select]=useState(0)
 const days=outlook(p,date)
 const current=days[i]
 const ceiling=Math.max(p.target,...days.map(d=>d.end),1)
 const events=days.map((d,index)=>({index,date:d.date,labels:[
   !index?'Snapshot':'',d.arrived?'Delivery +'+num(d.arrived):'',d.date===p.risk?'Shortage risk':'',
   d.date===p.request?'Request '+num(p.quantity):'',d.date===p.arrival?'If approved':'',index===days.length-1?'Day '+index:''
 ].filter(Boolean)})).filter(e=>e.labels.length)
 return <section className="card stack timeline">
 <div className="toolbar"><h2>Stock timeline</h2><StockHelp/></div>
 <p>Move through the forecast. Only existing orders count, assuming they arrive on time and pass inspection.</p>
 <div className="milestones">{events.map(e=><button key={e.date} aria-pressed={i===e.index} onClick={()=>select(e.index)}>
 <small>{day(e.date)}</small><b>{e.labels.join(' · ')}</b></button>)}</div>
 <div aria-live="polite" className="inset stack">
 <div className="toolbar"><strong>{day(current.date)}</strong><b>{num(current.end)} {i?'estimated at close':'available to ship'}</b></div>
 <div className="supplyGauge" aria-hidden="true"><div style={{width:100*current.end/ceiling+'%'}}/><i style={{left:100*p.safety/ceiling+'%'}}/></div>
 <small>Safety line · {num(p.safety)} units</small>
 <p>{i?num(current.start)+' opening + '+num(current.arrived)+' expected in − '+num(current.demand)+' forecast demand.':num(p.on_hand)+' counted − '+num(p.held)+' held. '+num(p.incoming)+' incoming excluded.'}
 {current.short>0&&' Potential unmet demand today · '+num(current.short)+' units.'}
 {current.date===p.request&&' Review a request for '+num(p.quantity)+' units.'}
 {current.date===p.arrival&&' If approved, the suggested '+num(p.quantity)+' could arrive today. Excluded here.'}</p>
 </div>
 <input type="range" aria-label="Forecast day" aria-valuetext={day(current.date)} min="0" max={days.length-1} value={i} onChange={e=>select(Number(e.target.value))}/>
 <div className="toolbar"><small>{day(date)}</small><small>{day(days[days.length-1].date)}</small></div>
 <details><summary>How this timeline works</summary><p>Each day adds the scheduled receipt once, then subtracts expected demand. Stock stops at zero. Unfilled demand is counted as missed, with no backlog. Suggested orders stay outside this balance. The request date uses available units plus open orders. If approved, a buyer confirms on the next working day and delivery takes {p.lead} calendar days, moving weekend arrivals to Monday.</p></details>
 </section>
}

const modes=['Delivery','Inspection','Low stock','Purchase']
export function Shelves({items}:{items:Data[]}){
 const [mode,choose]=useState(modes[0]),[index,next]=useState(0)
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const frame=requestAnimationFrame(()=>ref.current?.scrollIntoView({block:'start',behavior:'instant'}))
   return ()=>cancelAnimationFrame(frame)
 },[])
 const k=modes.indexOf(mode)
 const list=items.filter(p=>[p.incoming>0,p.held>0,p.low,p.due][k])
 const p=list[index]||list[0]
 const Symbol=[Truck,ShieldCheck,PackageOpen,ClipboardList][k]
 return <div className="stack" ref={ref} style={{scrollMarginTop:100}}>
 <Tabs label="Warehouse scenarios" options={modes} value={mode} set={s=>{choose(s);next(0)}}/>
 {p?<section className="inset stack scenario" aria-label="Warehouse simulation">
 <div className="toolbar"><b>Simulation · {p.code} · Bin {p.bin_location}</b>
 <select aria-label="Scenario product" value={p.code} onChange={e=>next(list.findIndex(r=>r.code===e.target.value))}>
 {list.map(r=><option key={r.code} value={r.code}>{r.code} · {r.name}</option>)}</select></div>
 <div className="stages" key={mode+p.code} aria-live="polite">
 <div><Symbol size={26}/><b>{[num(p.incoming)+' due '+day(p.receipt),num(p.on_hand)+' counted',num(p.available)+' available',num(p.available)+' + '+num(p.incoming)+' incoming'][k]}</b></div>
 <ArrowRight/><div><b>{['Inspect on arrival',num(p.held)+' held','Safety level '+num(p.safety),p.forecast==null?'Forecast unavailable':num(p.forecast)+' forecast / 30 days'][k]}</b></div>
 <ArrowRight/><div><b>{['Bin '+p.bin_location,num(p.available)+' can ship',num(p.incoming)+' on order',num(p.quantity)+' proposed'][k]}</b></div>
 </div>
 {k===0&&<p>A lorry is expected with {num(p.incoming)} units of {p.name}. If all pass inspection, those units can join bin {p.bin_location}. Only {num(p.available)} are available now. Check the timeline for demand before arrival.</p>}
 {k===1&&<p>Missing lot details or a failed check can block shipment. The cause of this hold is unrecorded here. Keep the {num(p.held)} held units separate. Only the Quality Supervisor can clear a hold. <a href="#knowledge/quality_procedure.docx">Read QUA-01</a></p>}
 {k===2&&<p>{p.incoming?'Delivery expected '+day(p.receipt)+'. ':'No open delivery. '}{num(p.available+p.incoming)} available plus on order against a reorder point of {num(p.threshold)}. {p.due?'Review a request now.':'Check supply before buying.'} {p.request&&!p.due&&'Next projected request on '+day(p.request)+'.'}</p>}
 {k===3&&<p>At or below the reorder point of {num(p.threshold)}. Review a request for {money(p.quantity*p.cost_sen/100)}. {p.arrival&&'If approved, delivery is expected '+day(p.arrival)+'.'} No order is placed.</p>}
 <a href={'#inventory/'+p.code}>See {p.code} stock plan →</a>
 </section>:<p>No matching products in this snapshot.</p>}
 <MapView items={items} focus={p?.code}/>
 </div>
}
