export const publicDemo = typeof document !== 'undefined' && document.documentElement.dataset.demo === 'public'
export type Page = 'home' | 'inventory' | 'analyst' | 'knowledge' | 'workflow' | 'benchmark'
export type Link = { page: Page; id?: string }
export type Data = Record<string, any>
export const pages: Page[] = ['home', 'inventory', 'analyst', 'knowledge', 'workflow', 'benchmark']
export function route(hash: string): Link {
  const [key, id] = hash.replace(/^#\/?/, '').split('/')
  return { page: pages.find((p) => p === key) ?? 'home', id: id || '' }
}
export const num = (value: number, max = 2) => value.toLocaleString('en-US', { maximumFractionDigits: max })
export const money = (value: number) =>
  'RM ' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const day = (s: string) =>
  s
    ? new Date(s + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'
export const match = (values: unknown[], search: string) =>
  values.join(' ').toLowerCase().includes(search.trim().toLowerCase())
export const reduced = (preference: string, system: boolean) => system || preference === 'yes'
export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Please refresh the page and try again.'
export function validateFile(file: File, types: string) {
  if (!(file.size > 0 && file.size <= 10485760)) throw Error('Choose a non-empty file up to 10 MB.')
  if (!types.split(',').some((ext) => file.name.toLowerCase().endsWith(ext)))
    throw Error('Choose one of these formats — ' + types)
}
const offline = publicDemo ? 'The free demo may be waking up. Wait a minute, then refresh.' : 'Cannot reach the local service. Open Start Roshan 3.0 and try again.'
export async function api<T = Data>(path: string, payload?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: payload === undefined ? 'GET' : 'POST',
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal,
    headers: { 'X-Roshan': '2', 'Content-Type': 'application/json' },
  }).catch((e) => {
    throw e.name === 'AbortError' ? e : Error(offline)
  })
  const data = await response.json().catch(() => {
    throw Error(publicDemo ? offline : 'The server could not finish. Try a smaller selection.')
  })
  if (!response.ok) throw Error(data.error || 'Check your entries and try again.')
  return data
}
export function sendFile(
  path: string,
  file: File,
  progress: (value: number) => void,
  onStart: (req: XMLHttpRequest) => void,
) {
  return new Promise<Data>((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', '/api/' + path)
    x.setRequestHeader('X-Roshan', '2')
    onStart(x)
    x.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.floor((e.loaded / e.total) * 100))
    }
    x.onerror = () => reject(Error(offline))
    x.onabort = () => reject(Error('Upload stopped.'))
    x.onload = () => {
      try {
        const d = JSON.parse(x.responseText)
        if (x.status >= 400) reject(Error(d.error || 'Check the file format.'))
        else resolve(d)
      } catch {
        reject(Error('Choose another file and try again.'))
      }
    }
    const body = new FormData()
    body.append('file', file)
    x.send(body)
  })
}
export function saveFile(name: string, value: string, format = 'text/html') {
  const href = URL.createObjectURL(new Blob([value], { type: format + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}
export function advise(text: string): Page | undefined {
  const choices: [Page, RegExp][] = [
    ['benchmark', /compare.*(ai|model|chatgpt|gemini|claude)|benchmark|llm|model|chatgpt|gemini|claude/],
    [
      'knowledge',
      /how (do|should)|approv|policy|policies|manual|document|rule|procedure|handbook|quality|pdf/,
    ],
    ['workflow', /recommend|solve|reduce|risk|plan|problem|decision|should|advice/],
    ['inventory', /stock|buy|supply|supplier|order|product|shelf|inventory|demand|warehouse/],
    ['analyst', /sales|data|sheet|csv|excel|profit|chart|revenue|analysis|number/],
  ]
  return choices.find(([, test]) => test.test(text.toLowerCase()))?.[0]
}
export function outlook(p:Data,date:string){
 const days=[{date,start:p.available as number,end:p.available as number,arrived:0,demand:0,short:0}]
 for(const [date,demand] of p.predicted){
   const start=days[days.length-1].end, arrived=p.receipt===date?p.incoming:0
   const balance=start+arrived-demand
   days.push({date,start,arrived,demand,end:Math.max(0,balance),short:Math.max(0,-balance)})
 }
 return days
}
