import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { number, showDate } from './ui'

export interface Series {
  name: string
  color: string
  values: number[]
}

const M = { top: 12, right: 12, bottom: 28, left: 44 }

/** Whole-number axis steps of 1, 2 or 5 times a power of ten. */
function axisTicks(max: number) {
  const rough = Math.max(max, 1) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(1, ([1, 2, 5, 10].find((n) => n * power >= rough) ?? 10) * power)
  const count = Math.ceil(Math.max(max, 1) / step)
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}

export default function LineChart({ title, days, series, height, area = false }: { title: string; days: string[]; series: Series[]; height: number; area?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const titleId = useId()

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const last = days.length - 1
  const plotW = Math.max(width - M.left - M.right, 1)
  const plotH = height - M.top - M.bottom
  const ticks = axisTicks(Math.max(0, ...series.flatMap((s) => s.values)))
  const x = (i: number) => M.left + (last > 0 ? (i / last) * plotW : plotW / 2)
  const y = (v: number) => M.top + plotH - (v / ticks[ticks.length - 1]) * plotH
  const labelEvery = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(plotW / 64))))
  const active = hover !== null && hover <= last ? hover : null

  function onKey(event: KeyboardEvent) {
    const from = active ?? last
    const next = { ArrowLeft: from - 1, ArrowRight: active === null ? last : from + 1, Home: 0, End: last }[event.key]
    if (event.key === 'Escape') setHover(null)
    if (next === undefined) return
    event.preventDefault()
    setHover(Math.min(last, Math.max(0, next)))
  }

  return (
    <figure>
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm">
        <span id={titleId} className="font-medium">{title}</span>
        {series.length > 1 && (
          <span className="flex flex-wrap gap-x-4">
            {series.map((s) => (
              <span key={s.name} className="flex items-center gap-1.5 text-muted">
                <span className="h-0.5 w-4" style={{ background: s.color }} aria-hidden="true" /> {s.name}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div
        ref={box}
        className="relative touch-pan-y"
        style={{ height }}
        tabIndex={0}
        role="group"
        aria-labelledby={titleId}
        aria-description="Usa las flechas izquierda y derecha para recorrer los días."
        onKeyDown={onKey}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(last)}
        onBlur={() => setHover(null)}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const at = e.clientX - e.currentTarget.getBoundingClientRect().left - M.left
          setHover(Math.min(last, Math.max(0, Math.round((at / plotW) * last))))
        }}
      >
        {width > 0 && (
          <svg width={width} height={height} className="block" aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'stroke-field' : 'stroke-line'} />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-xs tabular-nums">{number(t)}</text>
              </g>
            ))}
            {days.map((d, i) => (last - i) % labelEvery === 0 && x(i) > M.left + 10 && (
              <text key={d} x={Math.min(x(i), width - 17)} y={height - 8} textAnchor="middle" className="fill-muted text-xs tabular-nums">{showDate(d).slice(0, 5)}</text>
            ))}
            {active !== null && <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + plotH} className="stroke-field" />}
            {series.map((s) => {
              const points = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
              return (
                <g key={s.name}>
                  {area && <polygon points={`${x(0)},${y(0)} ${points} ${x(last)},${y(0)}`} fill={s.color} opacity={0.1} />}
                  <polyline points={points} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                </g>
              )
            })}
            {series.map((s) => (active !== null || last === 0) && (
              <circle key={s.name} cx={x(active ?? 0)} cy={y(s.values[active ?? 0])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
            ))}
          </svg>
        )}
        {active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-10 rounded-md border border-line bg-white px-3 py-2 text-sm whitespace-nowrap shadow-lg"
            style={x(active) > width / 2 ? { right: width - x(active) + 10 } : { left: x(active) + 10 }}
          >
            <p className="mb-1 text-xs text-muted">{showDate(days[active])}</p>
            {series.map((s) => (
              <p key={s.name} className="flex items-center gap-2">
                <span className="h-0.5 w-3" style={{ background: s.color }} aria-hidden="true" />
                <strong className="font-semibold tabular-nums">{number(s.values[active])}</strong>
                <span className="text-muted">{s.name}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  )
}
