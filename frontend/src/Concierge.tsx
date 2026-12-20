import {createContext,useContext,useState,useEffect,useRef,type ReactNode} from 'react'
import {ArrowRight,ArrowUp,Sparkles,Layers,ChevronRight,CalendarDays,AlertCircle,RotateCcw} from 'lucide-react'
import {api,num,day,message,type Data} from './lib'
import {Busy,Modal,useQuery,useShell} from './ui'

type Talk={open:()=>void;ask:(s:string)=>void;turns:Data[];busy:boolean;clear:()=>void;sheet?:Data;setSheet:(s?:Data)=>void;table:boolean;switchScope:(use:boolean)=>void;error:string}
export const Chat=createContext<Talk>(null!)
export function Conversation({children}:{children:ReactNode}){
 const [visible,show]=useState(false),[turns,change]=useState<Data[]>([]),[sheet,select]=useState<Data>(),[table,useTable]=useState(false)
 const [busy,wait]=useState(false),[error,fail]=useState('')
 const abort=useRef<AbortController|null>(null)
 function clear(){abort.current?.abort();abort.current=null;change([]);fail('');wait(false)}
 function switchScope(use:boolean){clear();useTable(use)}
 function setSheet(s?:Data){select(s);if(table)switchScope(false)}
 useEffect(()=>{
   function keyboard(e:KeyboardEvent){
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
      e.preventDefault();show(true)
    }
   }
   function close(){show(false)}
   window.addEventListener('keydown',keyboard)
   window.addEventListener('hashchange',close)
   return()=>{window.removeEventListener('keydown',keyboard);window.removeEventListener('hashchange',close)}
 },[])
 async function ask(q:string){
    const question=q.trim()
    if(!question||busy)return
    const c=new AbortController();abort.current=c
    wait(true);fail('')
    try{
     const a=await api('ask',{question,context:turns.at(-1)?.context,token:table&&sheet?sheet.token:''},c.signal)
     if(!c.signal.aborted)change(t=>[...t.slice(-14),{question,...a}])
    }catch(e){if(!c.signal.aborted)fail(message(e))}
    finally{if(c===abort.current)wait(false)}
 }
 return <Chat.Provider value={{open:()=>show(true),ask,turns,busy,clear,sheet,setSheet,table,switchScope,error}}>
 {children}
 {visible&&<Modal title="Roshan AI" close={()=>show(false)}><Assistant expanded dismiss={()=>show(false)}/></Modal>}
 </Chat.Provider>
}
function Answer({a,dismiss}:{a:Data;dismiss?:()=>void}){
 const peak=Math.max(1,...(a.chart||[]).map((r:Data)=>Math.abs(r.value)))
 return <article className="turn">
 <div className="questionBubble">{a.question}</div>
 <div className="reply">
 <h3>{a.answer}</h3>
 {a.reason&&<p>{a.reason}</p>}
 {!!a.chart?.length&&<div className="tinyBars" aria-label="Comparison">{a.chart.map((r:Data)=><div key={r.label}><span>{r.label}</span><i><b style={{width:(100*Math.abs(r.value)/peak)+'%'}}/></i><strong>{r.display}</strong></div>)}</div>}
 {a.limit&&<small>{a.limit}</small>}
 {a.source&&<details><summary><Layers size={15}/> Evidence · {a.source.split(' · ')[0]}</summary><p>{a.source}</p>
 {a.facts.map(([label,value]:string[],i:number)=><div className="sourceLine" key={i}><span>{label}</span><b>{value}</b></div>)}
 </details>}
 {a.href&&<a className="answerLink" href={'#'+a.href} onClick={dismiss}>{a.action}<ArrowRight size={15}/></a>}
 {a.context?.code&&['attention','buy'].includes(a.intent)&&a.href?.startsWith('inventory/')&&
 <a className="answerLink" href={'#workflow/'+a.context.code} onClick={dismiss}>Prepare a five-step review <ArrowRight size={15}/></a>}
 </div></article>
}
const suggestions=['Which product needs attention?','Compare October and November sales','Who approves an RM 6,000 order?']
export function Assistant({expanded=false,dismiss}:{expanded?:boolean;dismiss?:()=>void}){
 const {turns,ask,busy,clear,table,sheet,switchScope,error}=useContext(Chat)
 const [q,type]=useState('')
 const last=turns.at(-1),ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{const v=ref.current;if(v)v.scrollTop=v.scrollHeight},[turns,expanded,busy])
 function send(s:string){if(s.trim()&&!busy){ask(s);type('')}}
 const prompts=table?sheet?.examples?.slice(0,3)??[]:last?.suggest?.length?last.suggest:suggestions
 return <div className={'concierge '+(expanded?'inDialog':'card')}>
 <div className="talkTop">{!expanded&&<h2><Sparkles aria-hidden="true" size={20}/> Ask Roshan AI</h2>}
 <small>Rule-based · {table?'Selected analysis':'Company sample'}</small>
 {!!turns.length&&<button className="resetTalk" onClick={clear}><RotateCcw size={15}/>New chat</button>}</div>
 {sheet&&<label className="row scopeLabel"><input type="checkbox" checked={table} onChange={e=>switchScope(e.target.checked)}/>Use only {sheet.source} · changes clear chat</label>}
 <div className="chatLog" role="log" aria-label="Conversation" aria-live="polite" ref={ref}>
 {turns.map((a,i)=><Answer key={i+a.question} a={a} dismiss={dismiss}/>)}
 {busy&&<Busy>Checking the records…</Busy>}
 {error&&<p role="alert">{error}</p>}</div>
 <form className="talkInput" onSubmit={e=>{e.preventDefault();send(q)}}>
 <input value={q} maxLength={500} aria-label="Ask Roshan AI" placeholder={table?'Ask about the selected rows…':last?'Ask a follow-up…':'Ask a business question…'} onChange={e=>type(e.target.value)}/>
 <button type="submit" disabled={!q.trim()||busy} aria-label="Send question"><ArrowUp size={20}/></button>
 </form>
 <div className="prompts">{prompts.map((v:string)=><button key={v} onClick={()=>send(v)} disabled={busy}>{v}</button>)}</div>
 </div>
}
export function AskButton(){
 const {open}=useContext(Chat)
 return <button className="askEverywhere" onClick={open} title="Ask Roshan AI · Ctrl+K" aria-label="Open Roshan AI"><Sparkles size={17}/><span>Ask</span></button>
}
export function Briefing(){
 const {item:d,pending}=useQuery('briefing')
 const [list,show]=useState(false)
 const {dark}=useShell()
 if(!d)return <div className="card">{pending}</div>
 return <>
 <section className="dayBrief" aria-label="Business briefing">
 <img alt="" className="briefScene" src={'/scenes/'+(dark?'night':'day')+'0.jpg'}/>
 <div className="briefBody">
 <div className="briefStamp"><CalendarDays size={17}/>{day(d.date)} · Fictional company snapshot</div>
 <h1>Daily briefing</h1>
 <p className="hotline">{d.priorities[0]?.title||'No urgent checks'}</p>
 <p>{d.priorities[0]?.why}</p>
 {d.warning&&<p role="alert">{d.warning}</p>}
 <button className="primary" onClick={()=>show(true)}>Show me what to do <ArrowRight size={17}/></button>
 </div>
 <div className="briefMetrics">
 <a href="#inventory/low"><strong>{d.low} low stock</strong><span>{d.covered} with deliveries due</span></a>
 <a href="#inventory/due"><strong>{d.due} to reorder</strong><span>{d.cost} estimated</span></a>
 <a href="#inventory/held"><strong>{num(d.held)} on hold</strong><span>Blocked from shipping</span></a>
 <a href="#analyst/sample0"><strong>{d.sales||'Sales history'}</strong><span>Recorded through {day(d.end)}</span></a>
 </div></section>
 {list&&<Modal title="What to do first" close={()=>show(false)}>
 <p>In priority order · {day(d.date)}. No order is sent here.</p>
 {d.priorities.map((v:Data,i:number)=><section className="inset priority" key={i}>
 <div className="row">{!i&&<AlertCircle size={18}/>}<h3>{i+1}. {v.title}</h3></div>
 <p>{v.why}</p><b>{v.action}</b><small>{v.approval}</small>
 <a href={'#'+v.href} onClick={()=>show(false)}>{v.source}<ChevronRight size={15}/></a>
 </section>)}</Modal>}
 </>
}
