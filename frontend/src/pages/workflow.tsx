import { publicDemo } from '../lib'
import { useEffect, useState } from 'react'
import { api, message, type Data } from '../lib'
import { Busy, Choices, ErrorBox, Export, Head, Stats, Status, Table, useQuery, useShell } from '../ui'
import { Local } from '../Local'
export default function Workflow({ id }: { id: string }) {
  const { item: d, pending } = useQuery('options'),
    { record } = useShell()
  const [q, type] = useState(''),
    [job, set] = useState<Data>(),
    [key, save] = useState(''),
    [err, fail] = useState(''),
    [model, choose] = useState(''),
    [running, wait] = useState(false)
  useEffect(() => {
    if (/^RM-\d{3}$/.test(id))
      type('Should we reorder ' + id + ' now? Check incoming orders and shortage risk.')
    else if (id==='purchasing') type('Which products should we reorder now, what will they cost and who approves them?')
  }, [id])
  async function start(question: string) {
    if (running || !question.trim()) return
    wait(true)
    fail('')
    type(question)
    save('')
    try {
      const { key } = await api('workflow/start', { problem: question, model })
      save(key)
      set(undefined)
      while (true) {
        const info = await api('workflow/progress', { key })
        set(info)
        if (info.done) {
          if (info.result) record('workflow', 'Reviewed a business problem')
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 240))
      }
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  const result = job?.result
  if (!d) return pending
  return (
    <>
      <Head
        name="workflow"
        title="Solve a business problem"
        sub="Five checks bring stock, sales and procedures together."
      >
        <Status tone="violet">Rule-based workflow automation</Status>
      </Head>
      <div className="split">
        <section className="card stack assistant">
          <h2>What should we look into?</h2>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              start(q)
            }}
          >
            <textarea
              aria-label="Business problem"
              placeholder="How can we reduce unnecessary inventory costs?"
              value={q}
              disabled={running}
              onChange={(e) => type(e.target.value)}
              rows={3}
            />
            <div className="toolbar">
              <small>{publicDemo ? 'Uses fictional data and the three sample procedures.' : 'Uses the sample company and local library.'}</small>
              {running ? (
                <button
                  type="button"
                  disabled={!key}
                  onClick={() =>
                    api('workflow/progress', { key, action: 'cancel' }).catch((e) => fail(message(e)))
                  }
                >
                  Stop after this check
                </button>
              ) : (
                <button className="primary" disabled={!q.trim()}>
                  Run checks
                </button>
              )}
            </div>
          </form>
          <ErrorBox error={err || job?.error} />
          {!running && (
            <>
              <h3>Run a sample problem</h3>
              <Choices
                items={d.scenarios.map((s: string[]) => s[0])}
                pick={(name) => start(d.scenarios.find((s: string[]) => s[0] === name)[1])}
              />
            </>
          )}
          {publicDemo ? <small>Use fictional examples only. External AI is off.</small> : <Local model={model} select={choose} workflow />}
        </section>
        <section className="card stack">
          <div className="toolbar">
            <h2>Check progress</h2>
            {running && <Busy>Reviewing…</Busy>}
          </div>
          <div aria-live="polite" className="steps">
            {d.roles.map(([name, task]: string[], i: number) => {
              const [state, detail] = job?.states[i] || ['Waiting', task]
              return (
                <details className={'step ' + state} key={name}>
                  <summary>
                    <span>{i + 1}</span>
                    <b>{name.replace(' Agent', '')}</b>
                    <Status
                      tone={
                        state === 'Complete'
                          ? 'green'
                          : state === 'Review'
                            ? 'amber'
                            : state === 'Stopped'
                              ? 'red'
                              : 'blue'
                      }
                    >
                      {state}
                    </Status>
                  </summary>
                  <p>{task}</p>
                  {detail !== task && <p>{detail}</p>}
                </details>
              )
            })}
          </div>
          {job && (
            <details>
              <summary>Execution history</summary>
              {job.events.map(([i, state, t]: [number, string, string], n: number) => (
                <p key={n}>
                  {i + 1} · {state} · {t}
                </p>
              ))}
            </details>
          )}
        </section>
      </div>
      {result && (
        <section className="card stack view">
          <div className="toolbar">
            <h2>Action plan</h2>
            <Export
              name="Roshan business review.html"
              task={async () => (await api('workflow/progress', { key, action: 'report' })).file}
            />
          </div>
          <strong>{job?.question}</strong>
          <p>
            {result.mode} · {result.scope}
          </p>
          <Stats pairs={result.metrics} />
          {result.actions.map((v: Data, i: number) => (
            <div key={i} className="inset stack tight">
              <Status tone={i ? 'blue' : 'amber'}>{i ? 'Then review' : 'First priority'}</Status>
              <h3>{v.title}</h3>
              <p>{v.detail}</p>
            </div>
          ))}
          <p>{result.benefit}</p>
          <details>
            <summary>What the checks found</summary>
            {result.findings.map((v: Data, i: number) => (
              <div key={i}>
                <h3>{v.title}</h3>
                <p>{v.detail}</p>
              </div>
            ))}
          </details>
          <details>
            <summary>Company sources</summary>
            {result.sources.quotes.map((v: Data, i: number) => (
              <div key={i}>
                <strong>{v.reference}</strong>
                <p>{v.text}</p>
              </div>
            ))}
            {result.sources.notes.map((n: string) => (
              <p key={n}>{n}</p>
            ))}
          </details>
          {Object.keys(result.tables).map((k) => (
            <details key={k}>
              <summary>{k}</summary>
              <Table title={k} cols={result.tables[k][0]} rows={result.tables[k][1]} />
            </details>
          ))}
          <details>
            <summary>How the plan was calculated</summary>
            {result.basis.map((v: string) => (
              <p key={v}>{v}</p>
            ))}
          </details>
        </section>
      )}
    </>
  )
}
