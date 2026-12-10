import { useId, type CSSProperties } from 'react'

export type CreationKind = 'bridge' | 'car'
export type CreationPlayState = 'forging' | 'ready' | 'playing' | 'won'

function Pine({
  x,
  y,
  scale = 1,
  faded = false,
}: {
  readonly x: number
  readonly y: number
  readonly scale?: number
  readonly faded?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={faded ? 0.4 : 1}>
      <path d="M-7-63 5-65l5 67-11-4-11 5Z" fill="#79553e" />
      <path d="m-2-58 3 58" stroke="#b78c59" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M0-138c8 23 22 35 28 44l-12-1c9 16 22 28 29 35l-16-1c11 17 22 25 30 34-29 13-76 13-116-1 12-10 23-22 30-33l-15 2c12-14 22-23 29-36l-13 2c13-14 20-27 26-45Z"
        fill="#24695b"
      />
      <path
        d="M0-138c-2 37-11 76-29 111-9 2-19 2-28-1 12-10 23-22 30-33l-15 2c12-14 22-23 29-36l-13 2c13-14 20-27 26-45Z"
        fill="#388269"
      />
      <path
        d="M-23-91q19 7 39-4m-45 34q31 12 58 0m-58 32q32 10 62 2"
        fill="none"
        stroke="#70a580"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".5"
      />
    </g>
  )
}

function Flowers({ x, y, scale = 1 }: { readonly x: number; readonly y: number; readonly scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M-12 1q3-23-8-30M-1 1q1-16 10-22M2 0q13-4 19-15M-6 0q-14-1-20-11"
        fill="none"
        stroke="#478068"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill="#83aa73">
        <ellipse cx="-18" cy="-15" rx="7" ry="3" transform="rotate(45 -18 -15)" />
        <ellipse cx="6" cy="-10" rx="7" ry="3" transform="rotate(-42 6 -10)" />
      </g>
      <g fill="#f9e9b8">
        <circle cx="-20" cy="-29" r="5" />
        <circle cx="10" cy="-22" r="4" />
      </g>
      <circle cx="-20" cy="-29" r="2" fill="#d79a4c" />
      <circle cx="10" cy="-22" r="1.6" fill="#d79a4c" />
    </g>
  )
}

function Ninja({ happy = false }: { readonly happy?: boolean }) {
  const id = `rf-ninja-${useId().replace(/:/g, '')}`
  return (
    <g className="rf-little-ninja">
      <defs>
        <linearGradient id={id} x2=".8" y2="1">
          <stop stopColor="#487779" />
          <stop offset="1" stopColor="#203b4d" />
        </linearGradient>
      </defs>
      <ellipse cy="1" rx="22" ry="4" fill="#143f4933" />
      <g className="rf-ninja-leg rf-ninja-leg-back">
        <path d="m-10-22-6 16" stroke="#253d50" strokeWidth="12" strokeLinecap="round" />
        <path d="M-21-5h14v7h-18q-3-5 4-7" fill="#182f40" />
        <path d="M-21-1h14" stroke="#a6b8a4" strokeWidth="2" />
      </g>
      <g className="rf-ninja-leg rf-ninja-leg-front">
        <path d="m8-22 7 16" stroke="#365667" strokeWidth="12" strokeLinecap="round" />
        <path d="M11-5h9l7 4-1 3H9Z" fill="#1c3546" />
        <path d="M11-1h13" stroke="#a6b8a4" strokeWidth="2" />
      </g>
      <path d="M-13-45q13-7 27 0l4 26q-18 8-36 0Z" fill={`url(#${id})`} stroke="#213f4e" strokeWidth="1.5" />
      <path d="m-11-42 13 19 11-20M-14-20l26-1" fill="none" stroke="#85a49d" strokeWidth="2" opacity=".6" />
      <path d="m-14-38-12 12 3 5m37-17 12-11 4 4" fill="none" stroke="#315568" strokeWidth="10" strokeLinecap="round" />
      <circle cx="-25" cy="-23" r="5" fill="#f2c9a0" />
      <circle cx="29" cy="-47" r="5" fill="#f2c9a0" />
      <path d="M-17-24q18 5 34-1v6q-19 6-35-1Z" fill="#dcad59" />
      <circle cy="-21" r="4" fill="#ffe4a0" stroke="#a97636" strokeWidth="1.5" />
      <g className="rf-ninja-scarf">
        <path d="m19-67 25-8-7 12 8 7-27-1Z" fill="#d77b56" />
        <path d="m21-63 15-5" stroke="#f4b478" strokeWidth="2" strokeLinecap="round" />
      </g>
      <path
        d="M-25-58c-3-37 49-40 52-5l-2 18c-11 13-35 14-48 0Z"
        fill={`url(#${id})`}
        stroke="#203c4a"
        strokeWidth="2"
      />
      <path d="M-19-69q11-14 25-12" fill="none" stroke="#82a59e" strokeWidth="3" strokeLinecap="round" opacity=".75" />
      <path d="M-23-64q23-11 48-1l-1 14q-24 12-47 0Z" fill="#f4d4aa" />
      <path d="M-23-64q23-11 48-1" fill="none" stroke="#e8b669" strokeWidth="4" />
      <g className="rf-ninja-eyes">
        {happy ? (
          <path d="M-14-57q5-7 10 0m10 0q5-7 10 0" fill="none" stroke="#243b49" strokeWidth="3" strokeLinecap="round" />
        ) : (
          <>
            <ellipse cx="-9" cy="-58" rx="4" ry="5" fill="#243b49" />
            <ellipse cx="11" cy="-58" rx="4" ry="5" fill="#243b49" />
            <g fill="#fffaf0">
              <circle cx="-8" cy="-60" r="1.4" />
              <circle cx="12" cy="-60" r="1.4" />
            </g>
          </>
        )}
      </g>
      <path d="M-19-45q19-5 39-1l-3 10q-15 7-30-1Z" fill="#294859" />
      <path d="m-7-39 12 1" stroke="#648c8c" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  )
}

function Fox() {
  return (
    <g transform="translate(555 242)">
      <g className="rf-surprise-fox">
        <ellipse cx="14" cy="1" rx="37" ry="5" fill="#24473533" />
        <g className="rf-fox-tail">
          <path d="M13-9c12-24 47-31 44-10-2 18-20 23-41 20" fill="#c8793f" stroke="#9a5734" strokeWidth="1.5" />
          <path d="M43-31c19-2 19 14 7 24l-9-4 5-7-7-4Z" fill="#fff0ca" />
        </g>
        <path d="M-12-19q13-13 27 0l4 16-5 6H-14l-5-6Z" fill="#df9351" />
        <path d="M-8-20q12-4 17 1L4-1h-9Z" fill="#fff0cd" />
        <path d="M-14-5v7h8m15-7v7h8" stroke="#825438" strokeWidth="4" strokeLinecap="round" />
        <path
          d="m-21-24-3-28 20 14q8-2 15 0l17-15-3 30 6 5-8 2C10 0-10 0-24-15l-8-2Z"
          fill="#df9351"
          stroke="#b76b39"
          strokeWidth="1.5"
        />
        <path d="m-18-42-1 13 10-7m25-7-8 8 9 6" fill="#9f5a3d" />
        <path d="M-24-24q12 0 22 10 11-12 27-12l-6 13Q0 4-20-13Z" fill="#fff1d1" />
        <path d="M-16-23q5-6 10 0m12 0q5-6 10 0" fill="none" stroke="#443d39" strokeWidth="2.5" strokeLinecap="round" />
        <path d="m-4-13 4 4 4-4Z" fill="#443d39" />
        <path d="M0-9v4" stroke="#443d39" strokeWidth="1.5" />
        <g fill="#f4be83">
          <circle cx="-15" cy="-15" r="3" />
          <circle cx="15" cy="-15" r="3" />
        </g>
      </g>
    </g>
  )
}

function Star({ x, y, size = 1 }: { readonly x: number; readonly y: number; readonly size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path
        d="m0-13 4 9 10 1-7.5 6.5 2 10L0 8l-8.5 5.5 2-10L-14-3l10-1Z"
        fill="#f2c461"
        stroke="#b78436"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="m0-10 2.5 7-5 3Z" fill="#fff1b8" />
      <circle cx="-3" cy="-3" r="1.5" fill="#fff8d8" />
    </g>
  )
}

function Car({ color, shineId, happy }: { readonly color: string; readonly shineId: string; readonly happy: boolean }) {
  return (
    <g className="rf-detailed-car">
      <ellipse cy="11" rx="59" ry="6" fill="#163c4b33" />
      <path d="M-48-18h97v26h-97Z" fill="#203c4b" />
      <g transform="translate(1 -24) scale(.6)">
        <Ninja happy={happy} />
      </g>
      <path d="m-38-27 16-31h38l23 30Z" fill={color} stroke="#254b5777" strokeWidth="1.5" />
      <path d="m-18-52-11 23h51L12-52Z" fill="#c4e2dc" />
      <path d="m-13-50-9 19h9L-5-50Z" fill="#effbf1" opacity=".8" />
      <path d="M-1-53v25" stroke="#739a9c" strokeWidth="2" />
      <path d="M-53-27q10-7 20-3h68l22 9 5 18-9 8H-49l-10-7 1-16Z" fill={color} stroke="#2a4e5b88" strokeWidth="1.5" />
      <path d="M-53-27q10-7 20-3h68l22 9 5 18-9 8H-49l-10-7 1-16Z" fill={`url(#${shineId})`} />
      <path
        d="M-48-24H29l22 7m-64-6-2 25M31-22l6 24"
        fill="none"
        stroke="#fff4da"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".55"
      />
      <path d="M-58-6h118v7H-58Z" fill="#244853" opacity=".55" />
      <path d="M-52-2q4-23 22-23T-8-2m21 0q4-23 22-23T56-2" fill="#294b55" />
      <rect x="-5" y="-18" width="12" height="3" rx="1.5" fill="#f5dda4" />
      <rect x="48" y="-18" width="13" height="9" rx="4" fill="#fff0b1" stroke="#ba9d68" strokeWidth="1.5" />
      <path d="M51-5h11M-59-16h7" stroke="#f4d69b" strokeWidth="4" strokeLinecap="round" />
      {[-31, 34].map((x) => (
        <g key={x} transform={`translate(${x} 1)`}>
          <circle r="15" fill="#203c49" stroke="#152d3a" strokeWidth="2" />
          <circle r="10" fill="#e8c77f" stroke="#fff0bd" strokeWidth="1.5" />
          <g className="rf-wheel-spokes">
            <circle r="6.5" fill="#57717a" />
            <path d="M0-6v12M-5.2-3l10.4 6M-5.2 3 5.2-3" stroke="#bdcebf" strokeWidth="2" />
            <circle r="2" fill="#fff1bd" />
          </g>
          <path d="M-12-5q3-9 12-8" stroke="#637981" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      ))}
    </g>
  )
}

export function ChallengeArtwork({
  kind,
  state,
  planks,
  color,
  onLanded,
}: {
  readonly kind: CreationKind
  readonly state: CreationPlayState
  readonly planks: number
  readonly color: string
  readonly onLanded: () => void
}) {
  const id = `rf-world-${useId().replace(/:/g, '')}`
  const moving = state === 'playing' || state === 'won'
  const won = state === 'won'
  return (
    <svg
      className="rf-adventure-world"
      viewBox="0 0 640 400"
      role="img"
      aria-label={
        kind === 'bridge'
          ? `Ninja river crossing, ${planks} of 3 bridge planks placed`
          : 'Ninja car and a ramp over the river'
      }
    >
      <defs>
        <linearGradient id={`${id}-sky`} x2=".15" y2="1">
          <stop stopColor="#9bcacc" />
          <stop offset=".7" stopColor="#f6e7bb" />
          <stop offset="1" stopColor="#d4e0b6" />
        </linearGradient>
        <radialGradient id={`${id}-sun`}>
          <stop stopColor="#fff9cf" />
          <stop offset=".35" stopColor="#f9d794" stopOpacity=".7" />
          <stop offset="1" stopColor="#f9d794" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-cliff`} x2=".4" y2="1">
          <stop stopColor="#d3b384" />
          <stop offset=".5" stopColor="#a5825c" />
          <stop offset="1" stopColor="#6d7056" />
        </linearGradient>
        <linearGradient id={`${id}-water`} x2=".2" y2="1">
          <stop stopColor="#a6dfcf" />
          <stop offset=".5" stopColor="#51b8b5" />
          <stop offset="1" stopColor="#2a7f98" />
        </linearGradient>
        <linearGradient id={`${id}-wood`} x2="0" y2="1">
          <stop stopColor="#edc58c" />
          <stop offset=".45" stopColor="#c58a51" />
          <stop offset="1" stopColor="#916136" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x2=".25" y2="1">
          <stop stopColor="#fff8dc" stopOpacity=".45" />
          <stop offset=".55" stopColor="#fff8dc" stopOpacity="0" />
          <stop offset="1" stopColor="#102e43" stopOpacity=".25" />
        </linearGradient>
        <pattern id={`${id}-grain`} width="14" height="12" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="2" r=".7" fill="#4a5b4b" opacity=".025" />
          <circle cx="9" cy="8" r=".5" fill="#fff9de" opacity=".06" />
        </pattern>
        <filter id={`${id}-shadow`} x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="3" stdDeviation="2" floodColor="#143d45" floodOpacity=".23" />
        </filter>
      </defs>
      <path fill={`url(#${id}-sky)`} d="M0 0h640v400H0Z" />
      <circle cx="512" cy="68" r="107" fill={`url(#${id}-sun)`} />
      <circle cx="512" cy="68" r="28" fill="#ffedb2" />
      <circle cx="512" cy="68" r="33" fill="none" stroke="#fff4c5" strokeWidth="1.5" opacity=".5" />
      <g className="rf-story-clouds" fill="#fff9e7" opacity=".72">
        <path d="M43 84q-3-14 15-16 5-22 28-17 13-17 30-4 28-4 32 21 20-3 24 16Z" />
        <path d="M321 58q4-14 20-12 8-18 25-10 19-8 28 9 20-1 25 13Z" />
      </g>
      <g stroke="#779d9b" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7">
        <path d="m236 67 6-3 6 3m14 14 5-3 5 3" />
      </g>
      <path
        d="M-20 211C25 167 48 133 84 99c23 9 47 53 74 80 38-7 55-47 83-63 34 12 43 62 77 75 35-4 49-65 89-94 33 17 55 65 86 81 40-8 83-58 114-66l53 73v215H-20Z"
        fill="#83b2a5"
        opacity=".55"
      />
      <path d="m61 123 23-24 28 35-24-8-9 9-8-5Z" fill="#e1ebd1" opacity=".6" />
      <path d="m386 120 21-23 26 29-19-6-10 7Z" fill="#e7ebcd" opacity=".65" />
      <path
        d="M-20 217c72-16 84-74 132-68 39 6 47 56 92 52 36-3 62-59 96-63 47 15 48 62 92 64 45 5 68-60 102-61 47 2 66 43 87 42 29-2 53-40 79-31v248H-20Z"
        fill="#6c9d87"
      />
      <path d="M-10 222q137-42 257-16t230-6q94-28 173-8v208H-10Z" fill="#477e6b" />
      <g opacity=".65">
        <Pine x={26} y={218} scale={0.53} />
        <Pine x={180} y={220} scale={0.42} />
        <Pine x={472} y={213} scale={0.5} />
        <Pine x={625} y={224} scale={0.65} />
      </g>
      <g transform="translate(535 186) scale(.65)" opacity=".85">
        <path d="M-25 0h50v28h-50Z" fill="#cba87b" />
        <path d="M-39-1q22-8 39-23 16 15 39 23l-4 5H-35Z" fill="#365e60" />
        <path d="M-36 1h72M-8 8h16v20" stroke="#e4c58c" strokeWidth="3" />
        <path d="M-19 9v9m38-9v9" stroke="#6a7e64" strokeWidth="5" />
      </g>
      <path d="M301 185q19-7 38 0l9 52-60 6Z" fill="#afe2d2" />
      <path d="M309 189q6 25-5 49m26-49 5 48" stroke="#e9f6d9" strokeWidth="5" opacity=".7" fill="none" />
      <ellipse cx="320" cy="239" rx="50" ry="8" fill="#d7efe0" opacity=".65" />
      <path d="M0 225q121-35 220 5l-25 170H0Zm438 5q109-38 202-10v180H471Z" fill={`url(#${id}-cliff)`} />
      <g fill="none" stroke="#775c46" strokeWidth="3" opacity=".35">
        <path d="M18 282q76 16 184-6M8 327q90-17 189 2m281-47q67 13 153-6m-155 58q70-14 159-2M89 284l-10 42m43-41 14 43m393-43-10 46m62-47 15 43" />
      </g>
      <path d="m220 230-25 170h276l-33-170q-104 20-218 0" fill={`url(#${id}-water)`} />
      <path d="m226 237-10 66m220-62 14 77" stroke="#cdf1cf" strokeWidth="5" strokeLinecap="round" opacity=".45" />
      <path d="M0 226q121-35 220 4l-2 16Q111 214 0 244Zm438 4q109-38 202-10v19q-96-24-200 7Z" fill="#4d8a67" />
      <path
        d="M0 225q121-35 220 5m218 0q109-38 202-10"
        fill="none"
        stroke="#a9c382"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M-10 246q84-20 179-5l24 8q-104-7-203 14Zm464-1q94-22 196-2v16q-100-18-189 1Z" fill="#d8bb87" />
      <g className="rf-river-ripples" fill="none" stroke="#d1f1d7" strokeWidth="2" strokeLinecap="round" opacity=".65">
        <path d="M240 281q18 4 39 0m36 23q18 4 37 0m29-35 32 1m-152 57q17 4 35 0m22 39q28 7 55 0m11-33q16 3 32 0" />
        <path d="M291 262h28m29 82h25m-131 37h31m144-22h23" />
      </g>
      <g fill="#e5f4ce" opacity=".65">
        <circle cx="282" cy="290" r="1.6" />
        <circle cx="366" cy="321" r="2" />
        <circle cx="307" cy="352" r="1.3" />
        <circle cx="410" cy="386" r="1.5" />
      </g>
      <Pine x={43} y={234} scale={0.93} />
      <Pine x={603} y={235} scale={1.04} />
      <g fill="#99bd7c">
        <path d="m81 231 4-9 3 9 5-6-1 10m474-4 4-11 4 12 7-8-2 13" />
      </g>
      <g fill="#8e9275" stroke="#656e59" strokeWidth="1.5">
        <path d="m16 257 14-8 22 4 7 12-25 6-20-5Z" />
        <path d="m584 252 16-7 14 5 5 11-24 6-15-5Z" />
      </g>
      {kind === 'bridge' ? (
        <>
          <g fill="#9f744b" stroke="#6f563e" strokeWidth="1.5">
            <path d="M201 216h12v64l-6 4-6-4Zm247 0h12v64l-6 4-6-4Z" />
            <path d="m198 216 9-5 9 5-9 5Zm247 0 9-5 9 5-9 5Z" fill="#e7bc7d" />
          </g>
          <g className="rf-built-bridge">
            {Array.from({ length: planks }, (_, index) => (
              <g key={index} className="rf-plank-art" data-built-plank={index + 1}>
                <path
                  d={`m${210 + index * 80} 239 74-4 6 10v16l-80 5Z`}
                  fill="#805735"
                  stroke="#654932"
                  strokeWidth="1.5"
                />
                <path
                  d={`m${210 + index * 80} 239 74-4 6 10-76 6Z`}
                  fill={`url(#${id}-wood)`}
                  stroke="#b17f4e"
                  strokeWidth="1.5"
                />
                <path
                  d={`M${217 + index * 80} 241l62-3m-62 9 64-4m-57-1 12 4m18-6 12 4`}
                  stroke="#f5d8a2"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  opacity=".8"
                />
                <path
                  d={`M${228 + index * 80} 240v9m27-11v9m-34 8 50-3`}
                  stroke="#8c5c37"
                  strokeWidth="1.5"
                  fill="none"
                />
                <g fill="#5c4c3b">
                  <circle cx={218 + index * 80} cy="242" r="1.7" />
                  <circle cx={281 + index * 80} cy="240" r="1.7" />
                </g>
              </g>
            ))}
          </g>
          <path
            d="M207 266q123 28 247 0"
            fill="none"
            stroke="#6b573c"
            strokeWidth="5"
            opacity={planks === 3 ? 1 : 0.28}
          />
          <path
            d="M207 264q123 28 247 0"
            fill="none"
            stroke="#d8b376"
            strokeWidth="2.5"
            opacity={planks === 3 ? 1 : 0.28}
          />
          <g transform="translate(126 238)">
            <g
              className={`rf-ninja-journey${moving ? ' is-crossing' : ''}${won ? ' has-arrived' : ''}`}
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) onLanded()
              }}
            >
              <g className={state === 'playing' ? 'rf-ninja-bounce' : 'rf-ninja-idle'} filter={`url(#${id}-shadow)`}>
                <Ninja happy={won} />
              </g>
            </g>
          </g>
          {won && <Fox />}
        </>
      ) : (
        <>
          <g className="rf-timber-ramp">
            <path d="m178 247 77-51v67h-77Z" fill={`url(#${id}-wood)`} stroke="#805f3d" strokeWidth="2" />
            <path d="m189 249 53-35v39h-53Z" fill="#946b43" />
            <path d="m190 249 50-32m-49 5 48 31" stroke="#d9a769" strokeWidth="4" />
            <path d="m174 246 84-54" stroke="#f0cd91" strokeWidth="7" strokeLinecap="round" />
            <path d="m188 237 3 5m14-15 3 5m14-15 3 5m14-16 3 5" stroke="#9a6b40" strokeWidth="2" />
          </g>
          <path
            d="M467 233h25m-13-8 13 8-13 8"
            fill="none"
            stroke="#fff0ba"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform="translate(581 238)">
            <path d="M0 0v-66" stroke="#36595d" strokeWidth="4" />
            <circle cy="-66" r="4" fill="#e5bb6a" />
            <path d="M2-63q17-5 36 0v27q-18-5-36 0Z" fill="#fff3cd" stroke="#557569" strokeWidth="1.5" />
            <path d="M3-61h11v11H3Zm23 0h10v11H26ZM14-50h12v12H14Z" fill="#3d655d" />
          </g>
          <g transform="translate(117 240)">
            <g
              className={`rf-jumping-car${moving ? ' is-launched' : ''}${won ? ' has-landed' : ''}`}
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) onLanded()
              }}
            >
              {state === 'playing' && (
                <g className="rf-car-speed" fill="none" stroke="#f5f1c9" strokeWidth="3" strokeLinecap="round">
                  <path d="M-88-30h24m-37 12h34m-18 12h18" />
                </g>
              )}
              <g filter={`url(#${id}-shadow)`}>
                <Car color={color} shineId={`${id}-shine`} happy={won} />
              </g>
            </g>
          </g>
          {!won && (
            <g className="rf-flight-stars">
              <Star x={326} y={101} size={1.3} />
              <Star x={375} y={88} />
              <Star x={422} y={112} size={0.8} />
            </g>
          )}
          {won && (
            <g className="rf-landing-dust" fill="#e7c897" opacity=".7">
              <circle cx="492" cy="254" r="9" />
              <circle cx="514" cy="262" r="6" />
              <circle cx="558" cy="255" r="10" />
            </g>
          )}
        </>
      )}
      {won && (
        <g className="rf-adventure-stars">
          <Star x={265} y={125} />
          <Star x={320} y={89} size={1.5} />
          <Star x={378} y={125} />
          <Star x={214} y={87} size={0.7} />
          <Star x={431} y={83} size={0.7} />
          {Array.from({ length: 10 }, (_, index) => (
            <path
              key={index}
              className="rf-celebration-petal"
              d="M-2-4h4v8h-4Z"
              fill={['#e7ac55', '#e58c71', '#8fb79a'][index % 3]}
              style={
                {
                  '--petal-x': `${220 + index * 22}px`,
                  '--petal-y': `${76 + (index % 3) * 18}px`,
                  '--petal-rotate': `${index * 31}deg`,
                } as CSSProperties
              }
            />
          ))}
        </g>
      )}
      <path d="M0 370q79-29 191 2l-7 28H0Zm479 0q94-34 161-10v40H485Z" fill="#315e51" />
      <Flowers x={37} y={377} scale={1.2} />
      <Flowers x={154} y={391} scale={0.8} />
      <Flowers x={529} y={377} scale={0.9} />
      <Flowers x={612} y={372} scale={1.3} />
      <g transform="translate(356 367)">
        <ellipse rx="19" ry="7" fill="#95c18c" />
        <path d="m-1 0 10-5-4 8Z" fill="#3c8c7d" />
        <path d="M-4-4q-11-8-8-13 9-1 12 8 3-10 11-9 3 8-7 14Z" fill="#fff0c4" />
        <circle cy="-7" r="3" fill="#e8bb65" />
      </g>
      <g className="rf-forest-motes" fill="#fff0af">
        <circle cx="94" cy="168" r="2" />
        <circle cx="166" cy="270" r="1.6" />
        <circle cx="502" cy="154" r="1.8" />
        <circle cx="550" cy="286" r="2" />
      </g>
      <path fill={`url(#${id}-grain)`} d="M0 0h640v400H0Z" pointerEvents="none" />
    </svg>
  )
}
