import type { ReactNode } from 'react'
import { normalize } from './ui'

interface Drawing {
  shape: string
  details: string
  buttons?: [number, number][]
  extra?: (fill: string) => ReactNode
}

const INK = '#251a3a'

// All drawings share a 200 x 200 canvas.
const DRAWINGS = {
  shirt: {
    shape: 'M78 30 52 40Q44 44 41 54L22 138 44 144 58 88V172H142V88L156 144 178 138 159 54Q156 44 148 40L122 30 100 50Z',
    details: 'M106 56V172M114 88h20v18l-10 6-10-6ZM25 125l22 6M175 125l-22 6',
    buttons: [[100, 76], [100, 98], [100, 120], [100, 142], [100, 162]],
    extra: (fill) => <path d="M78 30 100 50 86 66 71 34ZM122 30 100 50 114 66 129 34Z" fill={fill} stroke={INK} />,
  },
  tee: {
    shape: 'M76 34 48 44 20 80 42 98 58 84V170H142V84L158 98 180 80 152 44 124 34Q100 56 76 34Z',
    details: 'M69 37Q100 68 131 37M25 74 47 92M175 74 153 92M58 161H142',
  },
  trousers: {
    shape: 'M62 22H138L146 178H108L100 78 92 178H54Z',
    details: 'M61 37H139M100 37V78M100 64Q111 62 111 37M80 37Q78 53 60 55M120 37Q122 53 140 55M55 168H93M107 168H145M78 22V37M122 22V37',
    buttons: [[100, 29.5]],
  },
  dress: {
    shape: 'M78 24 58 34 48 62 66 68 70 60Q74 78 72 92L46 178H154L128 92Q126 78 130 60L134 68 152 62 142 34 122 24 100 52Z',
    details: 'M84 112 74 178M116 112 126 178M100 130V178',
    extra: (fill) => (
      <path d="M72 92H128L131 102H69ZM100 97 93 126M100 97 107 126M100 97 84 88V106ZM100 97 116 88V106Z" fill={fill} stroke={INK} />
    ),
  },
  cardigan: {
    shape: 'M80 28 52 40Q44 46 42 56L24 140 46 146 58 92V172H142V92L154 146 176 140 158 56Q156 46 148 40L120 28 100 84Z',
    details: 'M73 31 93 90V172M127 31 107 90V172M58 160H93M107 160H142M66 160v12M75 160v12M84 160v12M116 160v12M125 160v12M134 160v12M27 126l22 6M173 126l-22 6M65 122H85V144H65ZM115 122H135V144H115Z',
    buttons: [[100, 98], [100, 116], [100, 134], [100, 152]],
  },
  skirt: {
    shape: 'M70 30H130L160 170H40Z',
    details: 'M67 44H133M82 44 68 170M94 44 89 170M106 44 111 170M118 44 132 170',
  },
} satisfies Record<string, Drawing>

/** Start of the category name -> drawing. Order matters: "camiseta" before "camisa". */
const CATEGORIES: [RegExp, keyof typeof DRAWINGS][] = [
  [/^(poler|camiset)/, 'tee'],
  [/^(camis|blus)/, 'shirt'],
  [/^(pantal|jean)/, 'trousers'],
  [/^vestid/, 'dress'],
  [/^(abrig|chalec|chaquet|sueter)/, 'cardigan'],
  [/^fald/, 'skirt'],
]

function isDark(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b < 110
}

/** Decorative: the product's name and color are always written next to it. */
export default function Garment({ category, color }: { category: string; color: string }) {
  const kind = CATEGORIES.find(([pattern]) => pattern.test(normalize(category).trim()))?.[1]
  const svg = { viewBox: '0 0 200 200', className: 'h-full', fill: 'none', strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round', 'aria-hidden': true } as const

  if (!kind) {
    const hanger = 'M88 44Q88 28 102 28 116 30 114 44 112 54 100 58V68M100 68 30 122Q20 136 36 138H164Q180 136 170 122Z'
    return (
      <svg {...svg}>
        <path d={hanger} stroke={INK} strokeWidth={13} />
        <path d={hanger} stroke={color} strokeWidth={7} />
      </svg>
    )
  }

  const drawing: Drawing = DRAWINGS[kind]
  const line = isDark(color) ? '#ffffff' : INK
  return (
    <svg {...svg}>
      <path d={drawing.shape} fill={color} stroke={INK} />
      <path d={drawing.details} stroke={line} strokeWidth={2} opacity={0.55} />
      {drawing.extra?.(color)}
      {drawing.buttons?.map(([x, y]) => <circle key={y} cx={x} cy={y} r={2.5} fill={line} opacity={0.75} />)}
    </svg>
  )
}
