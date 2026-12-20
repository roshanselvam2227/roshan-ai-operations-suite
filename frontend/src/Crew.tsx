import { memo, useId } from 'react'
import { num } from './lib'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const ease = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const palette = {
  pearl: ['#ffffff', '#f5faff', '#b5cdeb', '#6376b4'],
  steel: ['#afcbf0', '#56699a', '#1d3363', '#101832'],
  night: ['#39507d', '#172546', '#070e25'],
  ink: ['#253467', '#081b3c', '#020923'],
  lemon: ['#fff9bf', '#ffdb51', '#ffac1a', '#e3620c'],
  honey: ['#ffa626', '#ff791b', '#9d3312'],
  cobalt: ['#80ebff', '#2b9cff', '#3159f2', '#182798'],
  water: ['#6fcfff', '#2063ff', '#15379e'],
  aqua: ['#baffef', '#41eace', '#0ca696', '#007485'],
  brass: ['#93431a', '#ffe397', '#fffdbd', '#ffb529', '#985018', '#ffbf48', '#fffcaf', '#bb5c14'],
  rail: ['#84bae7', '#3d5592', '#142755', '#0b163a'],
}
function Paints({ id }: { id: string }) {
  return (
    <defs>
      {Object.entries(palette).map(([name, colors]) => (
        <linearGradient
          key={name}
          id={id + name}
          x1="0"
          x2={name === 'brass' ? 1 : 0.28}
          y1="0"
          y2={name === 'brass' ? 0 : 1}
        >
          {colors.map((v, i) => (
            <stop key={i} offset={i / (colors.length - 1)} stopColor={v} />
          ))}
        </linearGradient>
      ))}
      <radialGradient id={id + 'pool'}>
        <stop stopColor="#02051e" stopOpacity=".85" />
        <stop offset="1" stopColor="#02051e" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id + 'glow'}>
        <stop stopColor="#8dfbff" stopOpacity=".7" />
        <stop offset="1" stopColor="#129bff" stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}
const fill = (id: string, n: string) => 'url(#' + id + n + ')'
function Crate({ id, blue = false }: { id: string; blue?: boolean }) {
  const body = fill(id, blue ? 'cobalt' : 'lemon'),
    edge = fill(id, blue ? 'water' : 'honey')
  return (
    <g>
      <ellipse cy="24" rx="42" ry="6" fill={fill(id, 'pool')} />
      <rect x="-29" y="-21" width="58" height="46" rx="7" fill={edge} />
      <rect x="-29" y="-20" width="53" height="43" rx="6" fill={body} stroke="#fff" strokeOpacity=".45" />
      <path d="M-25 -24H22L30 -19H-31Z" fill={blue ? '#b0f6ff' : '#fff0ae'} />
      <rect x="-31" y="-20" width="62" height="8" rx="2" fill={edge} />
      <rect x="-31" y="-20" width="56" height="6" rx="2" fill={body} />
      <path d="M-25 -12H23V-8H-25" fill="#162160" opacity=".14" />
      <rect x="-13" y="-8" width="21" height="5" rx="2.5" fill={blue ? '#07217a' : '#a1400f'} />
      <rect x="-20" y="3" width="24" height="13" rx="2" fill="#fff" />
      {[0, 3, 5, 8, 12, 15, 18].map((x, i) => (
        <rect key={x} x={x - 18} y="6" width={i % 3 === 0 ? 2 : 1} height="7" fill="#1d2b52" />
      ))}
      <path d="M12 6V14M17 6V14" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".5" />
    </g>
  )
}
// The hands, load and feet share a coordinate frame so the load stays gripped on the lift.
function Porter({
  id,
  stride = 0,
  lift = 0,
  load = false,
  coin = false,
  wave = 0,
  small = false,
}: {
  id: string
  stride?: number
  lift?: number
  load?: boolean
  coin?: boolean
  wave?: number
  small?: boolean
}) {
  const c = (n: string) => fill(id, n)
  const suit = small ? 'aqua' : 'cobalt',
    y = -65 - lift
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <ellipse cy="0" rx="57" ry="12" fill={c('pool')} />
      {[-1, 1].map((side) => {
        const x = side * (14 + stride * 13),
          step = Math.max(0, side * stride) * 8
        return (
          <g key={side}>
            <path
              d={'M' + side * 10 + ' -52 L' + (side * 13 + stride * 6) + ' -29 L' + x + ' ' + (-6 - step)}
              fill="none"
              stroke="#0a1232"
              strokeWidth="15"
            />
            <rect x={x - 12} y={-14 - step} rx="7" width="27" height="14" fill={c('pearl')} />
            <rect x={x - 12} y={-5 - step} width="28" height="5" rx="2" fill="#6075a6" />
          </g>
        )
      })}
      <g transform={'translate(0 ' + -Math.abs(stride) * 4 + ')'}>
        <rect x="-25" y="-99" width="50" height="59" rx="19" fill={c(suit)} stroke="#a1deff" />
        <path
          d="M-17 -94L-5 -69V-51M17 -94L5 -69V-51"
          stroke="#e9ffff"
          strokeWidth="5"
          opacity=".92"
          fill="none"
        />
        <rect x="-23" y="-53" width="46" height="8" rx="3" fill={c('night')} />
        <rect x="-7" y="-53" width="14" height="8" rx="2" fill="#a8ecff" />
        <g transform={'rotate(' + (stride * 4 - wave * 8) + ' 0 -122)'}>
          <rect x="-42" y="-150" width="84" height="63" rx="29" fill={c('pearl')} />
          <rect
            x="-34"
            y="-142"
            width="70"
            height="47"
            rx="22"
            fill={c('ink')}
            stroke="#7385bc"
            strokeWidth="2"
          />
          <path
            d="M-25 -126 Q-18 -139 14 -135"
            stroke="#ffffff"
            opacity=".18"
            strokeWidth="5"
            fill="none"
          />
          <g className="buddyEyes">
            {[-1, 1].map((side) => (
              <g key={side}>
                <ellipse cx={side * 14 + 2} cy="-117" rx="13" ry="16" fill={c('glow')} />
                <rect x={side * 14 - 1} y="-125" width="7" height="15" rx="3.5" fill="#a4ffff" />
              </g>
            ))}
          </g>
          <path d="M-4 -107q6 5 12 0" fill="none" stroke="#8cffff" strokeWidth="2" />
          <path
            d="M-40 -139Q-40 -174 0 -176Q39 -175 40 -139"
            fill={c(small ? 'aqua' : 'lemon')}
            stroke="#ffefc0"
          />
          <rect
            x="-8"
            y="-178"
            width="16"
            height="32"
            rx="6"
            fill={c(small ? 'aqua' : 'lemon')}
            stroke="#ffffff66"
          />
          <rect
            x="-46"
            y="-147"
            width="92"
            height="10"
            rx="5"
            fill={c(small ? 'aqua' : 'lemon')}
            stroke="#fff5bf"
          />
          <path d="M-31 -155Q-27 -164 -16 -167" stroke="#ffffffab" strokeWidth="4" fill="none" />
        </g>
        {[-1, 1].map((k) => (
          <path
            key={k}
            d={
              'M' +
              k * 20 +
              ' -83 Q' +
              k * 42 +
              ' -72 ' +
              (k * (load ? 30 : 31) + (k === 1 ? wave * 14 : 0)) +
              ' ' +
              (load ? y : -58 - (k === 1 ? wave * 52 : 0) - k * stride * 12)
            }
            fill="none"
            stroke="#10244a"
            strokeWidth="14"
          />
        ))}
        {load && <g transform={'translate(0 ' + y + ')'}>{coin ? <Medal id={id} /> : <Crate id={id} />}</g>}
        {[-1, 1].map((k) => (
          <circle
            key={k}
            cx={k * (load ? 29 : 31) + (k === 1 ? wave * 14 : 0)}
            cy={load ? y : -58 - (k === 1 ? wave * 52 : 0) - k * stride * 12}
            r="10.5"
            fill={c('pearl')}
          />
        ))}
      </g>
    </g>
  )
}
const Bay = memo(function Bay({ id, bin }: { id: string; bin: string }) {
  const c = (n: string) => fill(id, n)
  return (
    <>
      <g opacity=".4" fill="none" stroke="#73caff" strokeWidth="1.3">
        <rect x="55" y="45" width="590" height="309" rx="82" />
        <rect x="66" y="56" width="568" height="286" rx="72" strokeDasharray="3 9" />
        <path d="M185 46V32H495V46M251 105V310M314 105V310M73 213H346" />
      </g>
      <ellipse cx="350" cy="388" rx="341" ry="38" fill={c('pool')} />
      <path d="M25 349Q12 349 5 382L1 393Q-2 416 37 416H664Q699 416 696 391L679 355Z" fill={c('night')} />
      <path
        d="M39 331H654Q672 331 677 345L694 377Q701 398 667 398H34Q0 398 6 378L19 347Q24 331 39 331Z"
        fill={c('rail')}
        stroke="#92caff"
        strokeWidth="1.6"
      />
      <path d="M29 400H672" stroke="#59f6ff" strokeWidth="2" strokeLinecap="round" opacity=".8" />
      {range(10).map((n) => (
        <path
          key={n}
          d={'M' + (75 + n * 61) + ' 338l' + (n - 5) * 5 + ' 55'}
          stroke="#bcd6ff"
          opacity=".16"
        />
      ))}
      <g transform="translate(357 94)">
        <rect width="314" height="269" rx="21" fill={c('night')} stroke="#7887bf" strokeWidth="2" />
        <rect
          x="9"
          y="8"
          width="296"
          height="250"
          rx="15"
          stroke="#b2e6ff"
          strokeOpacity=".39"
          fill={c('ink')}
        />
        <rect x="18" y="18" width="276" height="43" rx="8" fill="#0b1632" />
        <circle cx="40" cy="39" r="15" fill={c('glow')} />
        <circle cx="40" cy="39" r="4" fill="#80ffff" />
        <text x="60" y="46" fill="#b7e8ff" fontSize="19" fontWeight="650" letterSpacing="2">
          {bin === 'money' ? 'RM   ·   VAULT' : 'BIN  ·  ' + bin}
        </text>
        {[76, 163].map((y) => (
          <g key={y}>
            {range(4).map((n) => (
              <rect
                key={n}
                x={20 + n * 70}
                y={y}
                rx="6"
                width="65"
                height="74"
                stroke="#5e94fd"
                strokeOpacity=".39"
                strokeDasharray="4 5"
                fill="#4077f511"
              />
            ))}
            <rect x="16" y={y + 73} width="281" height="10" rx="4" fill={c('steel')} />
            <rect x="19" y={y + 73} width="275" height="2" rx="1" fill="#a1f2ff" />
          </g>
        ))}
      </g>
      <g transform="translate(114 294) scale(.74)">
        <Porter id={id} small wave={0.64} />
      </g>
      <g transform="translate(6 281)">
        <path d="M22 0V79M148 0V79" stroke="#141d45" strokeWidth="18" />
        <rect x="0" y="0" width="170" height="33" rx="16" fill={c('steel')} stroke="#bcd4ff" />
        {range(7).map((i) => (
          <g key={i}>
            <circle cx={16 + 23 * i} cy="16" r="10" fill={c('ink')} />
            <circle cx={16 + 23 * i} cy="16" r="5" fill={c('pearl')} />
          </g>
        ))}
        <rect x="9" y="38" width="154" height="41" rx="9" fill={c('night')} />
        <text
          x="86"
          y="65"
          textAnchor="middle"
          fontSize="18"
          letterSpacing="4"
          fontWeight="800"
          fill="#bcf6ff"
        >
          ROSHAN
        </text>
      </g>
    </>
  )
})
// One cycle moves one illustrated group of units. Credits happen only at the destination.
export function Warehouse({
  bin,
  fixed,
  trips,
  progress,
  out,
  done,
}: {
  bin: string
  fixed: number
  trips: number
  progress: number
  out: boolean
  done: number
}) {
  const id = useId(),
    cycle = Math.max(0, Math.min(trips - 1, Math.floor(progress * trips))),
    t = progress * trips - cycle
  const cash = bin === 'money',
    i = out ? Math.max(0, trips - 1 - cycle) : cycle
  const load = (blue = false) =>
    cash ? (
      <g opacity={blue ? 0.72 : 1}>
        <Medal id={id} />
      </g>
    ) : (
      <Crate id={id} blue={blue} />
    )
  const phase = out ? 1 - t : t
  const slot = (n: number) => [409 + 70 * (n % 4), 307 - 87 * Math.floor(n / 4)]
  const [tx, ty] = slot(fixed + i)
  const carry = ease((phase - 0.12) / 0.46),
    back = ease((phase - 0.68) / 0.32),
    put = ease((phase - 0.48) / 0.14)
  const x = 236 + (tx - 236) * (carry - back),
    up = (307 - ty) * (ease((phase - 0.19) / 0.27) - ease((phase - 0.73) / 0.22))
  const carrying = phase < 0.62 && trips > 0
  const stride = Math.sin((x - 236) / 13) * Math.min(1, Math.abs(x - 236) / 30, Math.abs(tx - x) / 30)
  const placed = trips ? i + (carrying ? 0 : 1) : 0
  const inTransit = out ? 1 - ease(phase / 0.12) : ease((phase - 0.81) / 0.19)
  const transfer = out ? phase < 0.12 : i < trips - 1 && phase > 0.81
  const remaining = trips - i - 1 - (transfer && !out ? 1 : 0)
  return (
    <svg className="warehouse" viewBox="0 0 700 440" aria-hidden="true">
      <Paints id={id} />
      <Bay id={id} bin={bin} />
      {range(8).map((n) => {
        const [a, b] = slot(n)
        return n < fixed + placed ? (
          <g key={n} transform={'translate(' + a + ' ' + b + ')'}>
            {load(n < fixed)}
          </g>
        ) : null
      })}
      {range(Math.min(2, Math.max(0, remaining))).map((n) => (
        <g
          key={n}
          transform={
            'translate(' +
            (121 - 70 * n + (transfer ? (out ? -70 * inTransit : -70 * (1 - inTransit)) : 0)) +
            ' 254)'
          }
        >
          {load()}
        </g>
      ))}
      <g transform={'translate(' + x + ' ' + (372 - up) + ')'}>
        {up > 0 && (
          <g>
            <path d={'M-32 0L32 ' + up + ' M32 0L-32 ' + up} stroke="#91bdff" strokeWidth="8" />
            <rect x="-49" width="98" height="9" rx="4" fill={fill(id, 'lemon')} />
          </g>
        )}
        <Porter
          id={id}
          coin={cash}
          stride={stride}
          lift={put * 1.5}
          wave={progress === 1 ? 0.94 : 0}
          load={carrying && !transfer}
        />
      </g>
      {transfer && (
        <g
          transform={
            'translate(' +
            (out ? 236 - inTransit * 115 : 121 + inTransit * 115) +
            ' ' +
            ((out ? 307 - 53 * inTransit : 254 + 53 * inTransit) - Math.sin(inTransit * Math.PI) * 34) +
            ')'
          }
        >
          {load()}
        </g>
      )}
      {done > 0 && (
        <g key={done} transform={'translate(' + tx + ' ' + (ty - 32) + ')'}>
          <path className="sparkMark" d="M0 -16L3 -3L15 0L3 3L0 16L-3 3L-15 0L-3 -3Z" fill="#fff6ac" />
        </g>
      )}
    </svg>
  )
}
function Medal({ id }: { id: string }) {
  return (
    <g>
      <circle r="29" fill={fill(id, 'brass')} stroke="#ffef9b" strokeWidth="2" />
      <circle r="23" fill={fill(id, 'lemon')} stroke="#c47e1b" strokeWidth="2" />
      <text textAnchor="middle" fontSize="20" y="7" fill="#9e540b" fontWeight="900">
        RM
      </text>
    </g>
  )
}
export type Month = { month: string; sen: number; units?: number }
export const label = (m: Month, long = false) =>
  new Date(m.month + '-01T12:00:00').toLocaleDateString('en-GB', {
    month: long ? 'long' : 'short',
    year: long ? 'numeric' : undefined,
  })
export function Vault({
  months,
  index,
  playing,
  choose,
}: {
  months: Month[]
  index: number
  playing: boolean
  choose: (i: number) => void
}) {
  const id = useId(),
    max = Math.max(...months.map((m) => m.sen), 1),
    spacing = 540 / months.length
  return (
    <div className="vault">
      <svg viewBox="0 0 700 405" aria-hidden="true">
        <Paints id={id} />
        <ellipse cx="375" cy="340" rx="337" ry="58" fill={fill(id, 'pool')} />
        {[1, 0].map((n) => (
          <g key={n} transform={'translate(0 ' + (330 - n * 220) + ')'}>
            <path d="M133 0H690" stroke="#9affe8" strokeOpacity=".3" strokeDasharray="3 6" />
            <text x="123" y="5" textAnchor="end" fill="#befbf0" fontSize="16">
              {n ? 'RM ' + num((n * max) / 100000, 1) + 'k' : '0'}
            </text>
          </g>
        ))}
        {months.map((m, i) => {
          const x = 145 + spacing * (i + 0.5),
            h = (220 * m.sen) / max,
            y = 330 - h
          return (
            <g key={m.month} opacity={i <= index ? 1 : 0.27} transform={'translate(' + x + ' 0)'}>
              {i === index && <ellipse cy="230" rx="80" ry="165" fill={fill(id, 'glow')} opacity=".57" />}
              <ellipse cy="339" rx="54" ry="15" fill={fill(id, 'pool')} />
              <g className={i === index ? 'coinRise' : ''} key={String(i === index)}>
                <path
                  d={'M-34 ' + y + 'v' + h + 'a34 12 0 0 0 68 0v-' + h + 'Z'}
                  fill={fill(id, 'brass')}
                />
                {range(Math.floor(h / 12)).map((j) => (
                  <path
                    key={j}
                    d={'M-34 ' + (330 - j * 12) + 'a34 12 0 0 0 68 0'}
                    fill="none"
                    stroke="#98480b"
                    strokeWidth="2"
                  />
                ))}
                <ellipse cy={y} rx="34" ry="12" fill={fill(id, 'lemon')} stroke="#fff4bc" strokeWidth="2" />
                <ellipse cy={y} rx="26" ry="8" fill="none" stroke="#d2861e" strokeWidth="2" />
              </g>
              {i === index && (
                <g transform={'translate(0 ' + (y - 41) + ')'}>
                  <g
                    className="dropCoin"
                    style={{ '--fromX': 79 - x + 'px', '--fromY': 353 - y + 'px' } as React.CSSProperties}
                  >
                    <Medal id={id} />
                  </g>
                </g>
              )}
            </g>
          )
        })}
        <g transform="translate(79 367) scale(.85)">
          <Porter id={id} coin load stride={playing ? 0.8 : 0} />
        </g>
      </svg>
      <div className="months">
        {months.map((m, i) => (
          <button
            key={m.month}
            onClick={() => choose(i)}
            aria-label={label(m, true)}
            aria-pressed={i === index}
          >
            {label(m)}
          </button>
        ))}
      </div>
    </div>
  )
}
