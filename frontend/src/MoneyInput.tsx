import { useLayoutEffect, useRef, type ClipboardEvent } from 'react'
import { money } from './ui'

const MAX_DIGITS = 9
const clean = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS)
  return digits && String(Number(digits))
}

/** Whole Chilean pesos, shown as $24.990 while typing. `value` holds only the digits. */
export default function MoneyInput({ name, value, onChange, required }: { name: string; value: string; onChange: (digits: string) => void; required?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  // Dots come and go while typing, so the cursor is kept by the digits to its right.
  const digitsAfter = useRef<number | null>(null)
  const shown = value && money(Number(value))

  useLayoutEffect(() => {
    if (digitsAfter.current === null || !input.current) return
    let position = shown.length
    for (let left = digitsAfter.current; left > 0 && position > 1; position--) {
      if (/\d/.test(shown[position - 1])) left--
    }
    if (shown[position - 1] === '.') position--
    input.current.setSelectionRange(position, position)
    digitsAfter.current = null
  })

  function paste(event: ClipboardEvent) {
    event.preventDefault()
    // "24.990,00" and "24990.50" carry cents; "24.990" does not.
    onChange(clean(event.clipboardData.getData('text').trim().replace(/[.,]\d{1,2}$/, '')))
  }

  return (
    <input
      ref={input}
      name={name}
      required={required}
      inputMode="numeric"
      autoComplete="off"
      placeholder="$0"
      className="input"
      value={shown}
      onPaste={paste}
      onChange={(e) => {
        const { value: text, selectionEnd } = e.target
        digitsAfter.current = text.slice(selectionEnd ?? text.length).replace(/\D/g, '').length
        onChange(clean(text))
      }}
    />
  )
}
