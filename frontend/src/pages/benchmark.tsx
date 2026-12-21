import { publicDemo } from '../lib'
import { useEffect, useState } from 'react'
import { Copy, Plus, SlidersHorizontal } from 'lucide-react'
import { api, message, num, type Data } from '../lib'
import { ErrorBox, Export, Head, Modal, Status, Table, useQuery, useShell, Empty } from '../ui'
import Chart from '../Chart'
function VerifiedPair({ study }: { study: Data }) {
  const [length, setLength] = useState(false)
  const [detail, select] = useState('Assessment')
  const [point, inspect] = useState(0)
  const check = study.checks[point]
  const maximum = length ? Math.max(...study.models.map((m: Data) => m.length)) : study.checks.length
  return (
    <div className="stack" data-testid="verified-pair">
      <section className="card stack">
        <div className="toolbar">
          <div className="stack tight">
            <small>Q01 · 1–20 December 2026 · Fictional inventory</small>
            <h2>{study.title}</h2>
          </div>
          <div className="tabs" role="group" aria-label="Comparison metric">
            <button aria-pressed={!length} onClick={() => setLength(false)}>Accuracy</button>
            <button aria-pressed={length} onClick={() => setLength(true)}>Reply length</button>
          </div>
        </div>
        <div className="models">
          {study.models.map((m: Data, i: number) => {
            const value = length ? m.length : m.matched
            return <article key={m.name} className="inset stack tight">
              <div className="toolbar"><h3>{m.name}</h3>
                <Status tone={length ? 'blue' : 'green'}>{length ? num(value) + ' characters' : value + ' / ' + maximum + ' correct'}</Status>
              </div>
              <div role="meter" aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={value}
                aria-label={m.name + (length ? ' characters' : ' matched checks')}
                style={{height:8, borderRadius:10, background:'var(--line)', overflow:'hidden'}}>
                <div style={{width:100 * value / maximum + '%',height:'100%',borderRadius:10,background:i ? 'var(--green)' : 'var(--blue)'}} />
              </div>
              <small>Manual reply · Version unknown · Time not measured</small>
            </article>
          })}
        </div>
        <small>{length ? 'Counts include formatting and line breaks. Shorter does not automatically mean better.' :
          'Each bar shows the four reference checks for this question. No time or overall score was assigned.'}</small>
        <p>{study.advice}</p>
        <details><summary>Original prompt and scoring method</summary>
          <div className="stack"><div className="inset pre">{study.prompt}</div>
          <p>{study.method}</p><p>{study.limit}</p><small>{study.source}</small></div>
        </details>
      </section>
      <section className="card stack">
        <div className="tabs" role="group" aria-label="Review details">
          {['Assessment','Check the maths','Original replies'].map(label =>
            <button key={label} aria-pressed={detail===label} onClick={()=>select(label)}>{label}</button>)}
        </div>
        {detail === 'Assessment' && <>
          <h2>How the replies compare</h2>
          <small>Written assessment by the coding assistant · No human ratings supplied</small>
          <div className="models">
            {study.models.map((m: Data,i:number)=>
              <article className="card stack" key={m.name}>
                <h3>{m.name}</h3>
                {study.notes.map((note:string[])=><div className="stack tight" key={note[0]}>
                  <b>{note[0]}</b><p>{note[i+1]}</p>
                </div>)}
              </article>)}
          </div>
        </>}
        {detail==='Check the maths' && <>
          <h2>Four checks against inventory.csv</h2>
          <Table title="Reference calculations" cols={['Check','Calculation','Pieces']}
            rows={study.checks.map((c: Data)=>[c.title,c.formula,c.value])} />
          <label>Compare the evidence
            <select value={point} onChange={e=>inspect(Number(e.target.value))}>
              {study.checks.map((c:Data,i:number)=><option key={c.title} value={i}>{c.title}</option>)}
            </select>
          </label>
          <div className="models">{study.models.map((m:Data,i:number)=>
            <article className="inset stack tight" key={m.name}>
              <b>{m.name} · Match</b><div className="pre">{check.quotes[i]}</div>
            </article>)}</div>
          <p>Optional percentage change · {study.percent}. Gemini also rounds to −4.9% in the text. Both are correct. No extra point applies.</p>
          <small>Held pieces are included in the count. They cannot ship. No unit value was given, so there is no money to round.</small>
        </>}
        {detail==='Original replies' && <>
          <h2>Original replies</h2>
          <small>Read-only copies. Code is displayed as text and never run.</small>
          <div className="models">{study.models.map((m:Data)=>
            <article className="card stack" key={m.name} style={{minWidth:0}}>
              <h3>{m.name}</h3><small>{m.method} · {num(m.length)} characters</small>
              <div className="pre" data-testid="original-answer">{m.answer}</div>
            </article>)}</div>
        </>}
      </section>
    </div>
  )
}
function Edit({
  d,
  model,
  n,
  update,
}: {
  d: Data
  model: string
  n: number
  update: (x: Data) => Promise<void>
}) {
  const saved = d.entries.find((v: Data) => v.model === model && v.number === n),
    entry = saved?.entry
  const [draft, set] = useState<Data>(entry || {}),
    [remove, confirm] = useState(false),
    [err, fail] = useState(''),
    [busy, wait] = useState(false)
  useEffect(() => set(entry || {}), [entry])
  const field = (key: string) => ({
    value: draft[key] ?? '',
    onChange: (e: { target: { value: string } }) => set({ ...draft, [key]: e.target.value }),
  })
  async function submit(action: string) {
    wait(true)
    fail('')
    const row = { ...draft }
    for (const k of ['accuracy', 'clarity', 'usefulness', 'consistency', 'seconds', 'repeat_seconds'])
      row[k] = row[k] == null || row[k] === '' ? null : Number(row[k])
    try {
      await update({ action, model, number: n, entry: action === 'save' && row.answer ? row : undefined })
      confirm(false)
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <article className="card stack">
      <div className="toolbar">
        <h2>{model}</h2>
        <Status tone={saved?.scores ? 'green' : entry ? 'amber' : 'blue'}>
          {saved?.scores ? num(saved.scores.Overall) + '/100' : entry ? 'Saved draft' : 'No answer yet'}
        </Status>
      </div>
      <label>
        Actual answer
        <textarea rows={8} {...field('answer')} placeholder="Paste the complete, unchanged answer" />
      </label>
      <label>
        Measured seconds · optional for a draft
        <input
          type="number"
          step="any"
          min="0"
          {...field('seconds')}
          placeholder="Leave blank if unknown"
        />
      </label>
      {d.run.repeated && (
        <>
          <label>
            Second answer
            <textarea {...field('repeat')} />
          </label>
          <label>
            Second time in seconds
            <input type="number" step="any" {...field('repeat_seconds')} />
          </label>
        </>
      )}
      <details>
        <summary>Rate the answer</summary>
        {Object.keys(d.levels).map((k) => (
          <label key={k}>
            {k} · {d.weights[k]}%
            <select {...field(k.toLowerCase())}>
              <option value="">Unrated</option>
              {d.levels[k].map((v: string, i: number) => (
                <option value={i} key={i}>
                  {i} · {v}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Evaluation notes
          <textarea {...field('notes')} />
        </label>
      </details>
      <div className="row">
        <button className="primary" disabled={busy || !draft.answer?.trim()} onClick={() => submit('save')}>
          {busy ? "Saving…" : "Save answer"}
        </button>
        {entry && <button onClick={() => confirm(true)}>Remove</button>}
      </div>
      {remove && (
        <Modal title="Remove the saved answer?" close={() => confirm(false)}>
          <p>This deletes {model}’s saved answer and ratings for this question.</p>
          <button disabled={busy} className="danger" onClick={() => submit('remove')}>
            Confirm removal
          </button>
        </Modal>
      )}
      <ErrorBox error={err} />
    </article>
  )
}
function Results({ d, active, n }: { d: Data; active: boolean; n: number }) {
  const [group, by] = useState('All tests')
  const summaries = group === 'All tests' ? d.summary : d.categories[group]
  const models = Object.keys(summaries),
    criteria = Object.keys(d.weights)
  const paired = d.entries.filter((v: Data) => v.number === n)
  const complete=paired.filter((x:Data)=>x.scores).sort((a:Data,b:Data)=>b.scores.Overall-a.scores.Overall)
  const winner=complete[0]
  return (
    <section className="card stack">
      <div className="toolbar">
        <h2>4 · Review the results</h2>
        <Status>{d.shared} shared timed questions</Status>
      </div>
      {complete.length>1 && <div className="inset stack">
        <h3>What made the difference on question {n}?</h3>
        {complete.slice(1).map((other:Data)=>{
          const gap=winner.scores.Overall-other.scores.Overall
          const reasons=criteria.map(k=>({k,diff:(winner.scores[k]-other.scores[k])*d.weights[k]/4})).filter(v=>v.diff!==0)
          return <div key={other.model}><b>{winner.model} {gap?'leads '+other.model+' by '+num(gap)+' points':'ties with '+other.model}</b>
          <p>{reasons.map(v=>v.k+' '+(v.diff>0?'+':'')+num(v.diff)).join(' · ')||'Identical ratings and speed band.'}</p></div>
        })}
        <small>Each difference is the rating gap × its weight ÷ 4. Speed comes from measured time. Other ratings are human judgments. This describes one question only.</small>
      </div>}
      <Table cols={['Model', 'Complete', 'Drafts', 'Missing']} rows={d.coverage} />
      {paired.length > 0 && (
        <>
          <h3>Question {n} · saved answers</h3>
          <div className="models">
            {paired.map((v: Data) => (
              <div className="inset stack tight" key={v.model}>
                <h3>{v.model}</h3>
                <div className="pre">{v.entry.answer}</div>
                {v.entry.repeat && (
                  <details>
                    <summary>Repeat</summary>
                    <div className="pre">{v.entry.repeat}</div>
                  </details>
                )}
                <small>{v.entry.notes}</small>
              </div>
            ))}
          </div>
          <Table
            cols={['Model', ...criteria, 'Seconds', 'Score / 100']}
            rows={paired.map((v: Data) => [
              v.model,
              ...criteria.map((k) => v.scores?.[k] ?? v.entry[k.toLowerCase()] ?? '—'),
              v.scores?.Seconds ?? v.entry.seconds ?? '—',
              v.scores?.Overall ?? 'Pending',
            ])}
          />
        </>
      )}
      <div className="toolbar">
        <h3>Comparable scores</h3>
        <select aria-label="Results category" value={group} onChange={(e) => by(e.target.value)}>
          {['All tests', ...Object.keys(d.categories)].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {models.length >= 2 ? (
        <>
          {active && (
            <Chart
              bar
              cols={['Model', 'Average score / 100']}
              rows={models.map((m) => [m, summaries[m].Overall])}
            />
          )}
          <Table
            cols={['Model', ...criteria, 'Median seconds', 'Average / 100']}
            rows={models.map((m) => [
              m,
              ...criteria.map((k) => num(summaries[m][k])),
              num(summaries[m].Seconds),
              num(summaries[m].Overall),
            ])}
          />
        </>
      ) : (
        <Empty>
          {d.matchesReview ? 'Timed scores unavailable.' : 'Comparison pending.'} A chart appears after at least two selected models have all ratings and
          measured times for the same question in this group.
        </Empty>
      )}
      <h3>Next steps · timed tests</h3>
      {d.tips.map((v: string) => (
        <p key={v}>{v}</p>
      ))}
    </section>
  )
}
export default function Benchmark({ active }: { active: boolean }) {
  const { item, pending } = useQuery('benchmark'),
    [current, show] = useState<Data>(),
    d = current || item
  const { notify } = useShell(),
    [category, filter] = useState('All'),
    [n, select] = useState(1),
    [err, fail] = useState(''),
    [modal, toggle] = useState(''),
    [labels, set] = useState(''),
    [name, type] = useState(''),
    [repeat, check] = useState(false),
    [manual, edit] = useState(false)
  if (!d) return pending
  const reviewing = !!d.review && !manual
  const question = d.questions[n - 1]
  const options = (c: string) => d.questions.filter((q: Data) => c === 'All' || q.category === c)
  async function update(payload: Data) {
    const result = await api('benchmark', { run: d?.run.id, ...payload })
    if (payload.action === 'save' || payload.action === 'remove') {
      show((old) => {
        const prev = old || d
        return {
          ...result,
          entries: result.entries.map((v: Data) =>
            v.model === payload.model
              ? v
              : prev?.entries.find((e: Data) => e.model === v.model && e.number === v.number) || v,
          ),
        }
      })
    } else show(result)
    toggle('')
    fail('')
    notify(
      payload.action === 'remove'
        ? 'Answer removed'
        : payload.action === 'read'
          ? 'Comparison opened'
          : publicDemo ? 'Saved for this session' : 'Saved on this PC',
    )
  }
  function settings(kind: string) {
    toggle(kind)
    set(d?.run.models.join('\n'))
    type('')
    check(false)
    fail('')
  }
  return (
    <>
      <Head
        name="benchmark"
        title="Compare AI models"
        sub={reviewing ? "One prompt · Two genuine replies · Untimed review" : publicDemo ? "Use non-sensitive answers only. Drafts expire after 30 minutes idle or a server restart." : "Manual testing · Paste real answers and give your own ratings."}
      >
        <Export
          disabled={!reviewing && !d.entries.length}
          name="Roshan comparison.html"
          task={async () => (await api('benchmark', { action: reviewing ? 'review_report' : 'report', run: d.run.id })).file}
        />
      </Head>
      {d.review ? <div className="row">
        <div className="tabs" role="group" aria-label="Comparison mode">
          <button aria-pressed={reviewing} onClick={()=>edit(false)}>Verified comparison</button>
          <button aria-pressed={!reviewing} onClick={()=>edit(true)}>Manual testing</button>
        </div>
      </div> : <p role="status">The Q01 reference or answers could not be verified. Manual tests are still available.</p>}
      {reviewing && <VerifiedPair study={d.review}/>}
      <div hidden={reviewing}>
      <div className="stack">
      {d.matchesReview && <div className="inset">The saved Q01 replies match the verified comparison. The timed rubric remains incomplete. Editing these drafts will not change the verified originals.</div>}
      <section className="card stack">
        <h2>1 · Choose a business question</h2>
        <div className="row">
          <label>
            Topic
            <select
              value={category}
              onChange={(e) => {
                filter(e.target.value)
                select(options(e.target.value)[0].number)
              }}
            >
              {['All', ...Object.keys(d.categories)].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="grow">
            Question · {d.questions.length} available
            <select value={n} onChange={(e) => select(Number(e.target.value))}>
              {options(category).map((q: Data) => (
                <option key={q.code} value={q.number}>
                  {q.code} · {q.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="inset stack">
          <div className="pre">{question.prompt}</div>
          <div className="row">
            <button
              className="primary"
              onClick={() =>
                navigator.clipboard
                  .writeText(question.prompt)
                  .then(() => notify('Prompt copied'))
                  .catch(() => fail('Select the text and press Ctrl+C to copy.'))
              }
            >
              <Copy size={16} />
              Copy prompt
            </button>
            <small>Start a fresh chat in each tool. Time each reply.</small>
          </div>
        </div>
        <h2>2 · Choose your models</h2>
        <div className="toolbar">
          <label>
            Test history
            <select
              value={d.run.id}
              onChange={(e) =>
                update({ action: 'read', run: Number(e.target.value) }).catch((e) => fail(message(e)))
              }
            >
              {d.runs.map((r: Data) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button onClick={() => settings('select')}>
              <SlidersHorizontal size={17} />
              Choose models
            </button>
            <button onClick={() => settings('create')}>
              <Plus size={17} />
              New test
            </button>
          </div>
        </div>
        <div className="row">
          {d.run.models.map((m: string) => (
            <Status key={m} tone="violet">
              {m}
            </Status>
          ))}
          <small>Labels only · no provider connection</small>
        </div>
        <details>
          <summary>How to run a fair comparison</summary>
          {d.guide.map((v: string) => (
            <p key={v}>{v}</p>
          ))}
          <p>{d.rule}</p>
        </details>
        <h2>3 · Add and rate real replies</h2>
        <p>Check correctness against the four points below. Check completeness by looking for missing points. Rate clarity for ease of reading and usefulness for practical next steps. Record any instructions the reply missed in your notes. These checks inform your ratings and carry no extra points.</p>
        <p>Use a stopwatch from sending the question to the complete reply. Only a repeat test can check consistency across two replies.</p>
        <details>
          <summary>Reference answer · four accuracy points</summary>
          <ol>
            {question.points.map((v: string) => (
              <li key={v}>{v}</li>
            ))}
          </ol>
          <small>{question.source}</small>
        </details>
        <details>
          <summary>How scores work</summary>
          <p>{d.formula}</p>
          <p>{d.speed}</p>
          <p>{d.rule}</p>
          <Table
            cols={['Criterion', 'Weight', 'How to assess']}
            rows={Object.keys(d.weights).map((k) => [
              k,
              d.weights[k] + '%',
              d.levels[k]?.join(' → ') || 'Measured time',
            ])}
          />
        </details>
        <small>
          Save each reply before changing tests or questions. Untimed replies remain drafts. Ratings are
          human judgements. Check instructions and professional writing when scoring clarity and usefulness.
        </small>
        {!modal && <ErrorBox error={err} />}
      </section>
      <div className="models">
        {d.run.models.map((m: string) => (
          <Edit key={d.run.id + ':' + m + ':' + n} d={d} n={n} model={m} update={update} />
        ))}
      </div>
      <Results d={d} active={active && !reviewing} n={n} />
      </div>
      </div>
      {modal && (
        <Modal title={modal === 'create' ? 'New test' : 'Choose models'} close={() => toggle('')}>
          {modal === 'create' && (
            <>
              <label>
                Test name
                <input value={name} onChange={(e) => type(e.target.value)} />
              </label>
              <label className="row">
                <input type="checkbox" checked={repeat} onChange={(e) => check(e.target.checked)} />
                Use two fresh replies per question
              </label>
            </>
          )}
          <label>
            Model names · one per line
            <textarea rows={5} value={labels} onChange={(e) => set(e.target.value)} />
          </label>
          <p>
            Include version names if you know them. Removing a label hides its answers. Add it again to
            restore them.
          </p>
          <div className="row">
            {d.known
              .filter((m: string) => !labels.split('\n').includes(m))
              .map((m: string) => (
                <button key={m} onClick={() => set(labels + '\n' + m)}>
                  + {m}
                </button>
              ))}
          </div>
          <ErrorBox error={err} />
          <button
            className="primary"
            onClick={() =>
              update({
                action: modal,
                name,
                repeated: repeat,
                models: labels
                  .split('\n')
                  .map((v) => v.trim())
                  .filter(Boolean),
              }).catch((e) => fail(message(e)))
            }
          >
            Save test
          </button>
        </Modal>
      )}
    </>
  )
}
