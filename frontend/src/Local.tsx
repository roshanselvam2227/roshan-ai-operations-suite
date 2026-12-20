import { Status, useQuery } from './ui'
export function Local({
  model,
  select,
  workflow = false,
}: {
  model: string
  select: (s: string) => void
  workflow?: boolean
}) {
  const { item: d, retry } = useQuery('options')
  return (
    <details>
      <summary>{model ? 'Local model requested · ' + model : 'Optional local AI'}</summary>
      <p>
        {workflow
          ? 'A loaded model can prioritise verified choices. The calculations stay rule-based.'
          : 'A loaded model can select exact sentences from matching passages.'}{' '}
        Choosing it sends your question and relevant material to LM Studio on this PC.
      </p>
      <div className="row">
        {d?.models.length || model ? (
          <select aria-label="Local model" value={model} onChange={(e) => select(e.target.value)}>
            <option value="">No model</option>
            {d?.models.map((m: string) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        ) : (
          <Status>No loaded model detected</Status>
        )}
        <button onClick={retry}>Check again</button>
      </div>
    </details>
  )
}
