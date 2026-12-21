import { publicDemo } from '../lib'
import { useEffect, useState, useRef } from 'react'
import { ArrowUp, BookOpen, RefreshCw, Trash2 } from 'lucide-react'
import {
  Busy,
  Choices,
  Empty,
  ErrorBox,
  Head,
  Modal,
  SearchBox,
  Status,
  Tabs,
  Upload,
  useQuery,
  useShell,
} from '../ui'
import { api, match, message, type Data } from '../lib'
import { Local } from '../Local'
const examples = [
  'Who approves purchase orders above RM 5,000?',
  'Who can clear a quality hold?',
  'When should I request replenishment?',
  'How many pieces should I inspect per lot?',
]
export default function Knowledge({ id }: { id: string }) {
  const { item: d, retry, pending } = useQuery('documents'),
    { notify } = useShell()
  const [chat, say] = useState<Data[]>([]),
    [q, type] = useState(''),
    [mode, switchTo] = useState('Ask'),
    [scope, select] = useState(''),
    [search, find] = useState(''),
    [model, choose] = useState('')
  const [busy, wait] = useState(false),
    [doc, preview] = useState<Data>(),
    [err, fail] = useState(''),
    [del, remove] = useState<Data>()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => {
    if (id === 'approval') type(examples[0])
  }, [id])
  useEffect(()=>{
    const target=d?.docs.find((doc:Data)=>doc.shared&&doc.name===id)
    if(target){select(target.uid);void inspect(target.uid)}
  },[d,id])
  async function ask(question: string) {
    if (!question.trim() || busy) return
    wait(true)
    fail('')
    type(question)
    const c = (controller.current = new AbortController())
    try {
      const r = await api(
        'documents/ask',
        { question, uid: scope, model, search: mode === 'Search text' },
        c.signal,
      )
      say((old) => [{ question, ...r }, ...old])
      type('')
    } catch (e) {
      if (!c.signal.aborted) fail(message(e))
    } finally {
      wait(false)
    }
  }
  async function inspect(uid: string, erase = false) {
    try {
      fail('')
      const doc = await api('documents/read', { uid, remove: erase })
      if (erase) {
        remove(undefined)
        if (scope === uid) select('')
        say([])
        notify('Removed from this PC')
        retry()
      } else preview(doc)
    } catch (e) {
      remove(undefined)
      fail(message(e))
    }
  }
  const selected = d?.docs.filter((v: Data) => match([v.name, v.title], search)) || []
  return (
    <>
      <Head
        name="knowledge"
        title="Ask a company question"
        sub={publicDemo ? "Search the three sample procedures and check their sources." : "Find exact words in the procedures and your local documents."}
      >
        <button
          disabled={busy}
          onClick={() => {
            say([])
            type('')
            select('')
            fail('')
          }}
        >
          New conversation
        </button>
      </Head>
      <div className="split">
        <div className="stack">
          <section className={'card stack assistant ' + (busy ? 'thinking' : '')}>
            <div className="toolbar">
              <Status tone={model ? 'violet' : 'blue'}>
                {model ? 'Local AI requested' : 'Document search & answer extraction'}
              </Status>
              <Tabs label="Question mode" options={['Ask', 'Search text']} value={mode} set={switchTo} />
            </div>
            <form
              className="stack tight"
              onSubmit={(e) => {
                e.preventDefault()
                ask(q)
              }}
            >
              <textarea
                rows={3}
                aria-label="Company question"
                placeholder="What do you need to know?"
                value={q}
                disabled={busy}
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    ask(q)
                  }
                }}
              />
              <div className="row">
                <select
                  className="grow"
                  aria-label="Search in"
                  disabled={busy}
                  value={scope}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">All documents</option>
                  {d?.docs.map((v: Data) => (
                    <option key={v.uid} value={v.uid}>
                      {v.name}
                    </option>
                  ))}
                </select>
                {busy ? (
                  <button type="button" onClick={() => controller.current?.abort()}>
                    Stop
                  </button>
                ) : (
                  <button className="primary" disabled={!q.trim()}>
                    {mode}
                    <ArrowUp size={16} />
                  </button>
                )}
              </div>
            </form>
            {busy && <Busy>Checking passages…</Busy>}
            <ErrorBox error={err} />
            {!chat.length && (
              <>
                <h3>Questions to try</h3>
                <Choices items={examples} pick={ask} />
              </>
            )}
            {publicDemo ? <small>Use fictional questions only. External AI is off.</small> : <Local model={model} select={choose} />}
          </section>
          <div className="stack" aria-live="polite">
            {chat.map((r, i) => (
              <article key={chat.length - i} className="card stack view">
                <div className="bubble">{r.question}</div>
                {r.hits ? (
                  r.hits.length ? (
                    r.hits.map((h: Data, j: number) => (
                      <div key={j}>
                        <strong>{h.reference}</strong>
                        <p>{h.text}</p>
                      </div>
                    ))
                  ) : (
                    <Empty>No passage found. Try a shorter search.</Empty>
                  )
                ) : (
                  <>
                    <Status tone={r.reference ? 'green' : 'amber'}>
                      {r.reference ? r.method : 'No answer found'}
                    </Status>
                    <div className="pre">{r.text}</div>
                    {r.note && <p>{r.note}</p>}
                    {r.reference && (
                      <details className="inset">
                        <summary>View source · {r.reference}</summary>
                        <div className="pre">{r.evidence}</div>
                      </details>
                    )}
                  </>
                )}
                {r.errors?.map((v: string) => (
                  <p key={v}>{v}</p>
                ))}
              </article>
            ))}
          </div>
        </div>
        <aside className="card stack">
          <div className="toolbar">
            <h2>Document library</h2>
            <button
              aria-label="Refresh index"
              title="Re-read the document index"
              onClick={retry}
            >
              <RefreshCw size={17} />
            </button>
          </div>
          {!publicDemo && <Upload
            path="documents/upload"
            types=".pdf,.docx,.txt"
            label="Add document"
            done={(v) => {
              select(v.uid)
              retry()
              notify('Indexed ' + v.count + ' passages. Searching this document.')
            }}
          />}
          <small>
            {publicDemo ? 'Read-only procedures · Uploads are off in this public demo.'
              : 'Extracted text stays on this PC until removed. Shared procedures are read-only. Refresh to re-read sources.'}
          </small>
          <SearchBox label="Find a document" value={search} set={find} />
          {pending}
          {d?.errors.map((s: string) => (
            <ErrorBox error={s} key={s} />
          ))}
          {d && !selected.length && <Empty>No documents match.</Empty>}
          {selected.map((v: Data) => (
            <div className="inset stack tight" key={v.uid}>
              <b>{v.name}</b>
              <small>
                {v.shared ? 'Company' : 'Uploaded'} · {v.count} indexed passages
              </small>
              {v.note && <p>{v.note}</p>}
              <div className="row">
                <button onClick={() => inspect(v.uid)}>
                  <BookOpen size={16} />
                  Preview
                </button>
                {!publicDemo && !v.shared && (
                  <button onClick={() => remove(v)}>
                    <Trash2 size={16} />
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </aside>
      </div>
      {doc && (
        <Modal title={doc.name} close={() => preview(undefined)}>
          {doc.passages.map((v: Data, i: number) => (
            <div key={i}>
              <strong>
                {v.location} · {v.heading}
              </strong>
              <p className="pre">{v.text}</p>
            </div>
          ))}
        </Modal>
      )}
      {del && (
        <Modal title="Remove this document?" close={() => remove(undefined)}>
          <p>
            This will remove {del.name} from the local library and clear this conversation. The original
            file stays where it is.
          </p>
          <div className="row">
            <button onClick={() => remove(undefined)}>Cancel</button>
            <button className="danger" onClick={() => inspect(del.uid, true)}>
              Confirm removal
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
