import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { parseCommaList } from '@/lib/validation/commaList'

interface CommaListInputProps {
  id?: string
  placeholder?: string
  value: string[]
  onChange: (values: string[]) => void
  className?: string
}

/**
 * A text input for a comma-separated list (thickness options, variant
 * values, ...) that keeps the seller's raw text editable while typing —
 * including a trailing comma — and only parses it into the final string[]
 * on blur. Parsing on every keystroke (the previous implementation) made
 * React immediately re-render `value={arr.join(', ')}` after every
 * keystroke, which silently deleted the trailing comma the user had just
 * typed, making it impossible to type "3mm, 5mm," normally.
 */
export function CommaListInput({ id, placeholder, value, onChange, className }: CommaListInputProps) {
  const [raw, setRaw] = useState(() => value.join(', '))

  return (
    <Input
      id={id}
      placeholder={placeholder}
      value={raw}
      onChange={(e) => setRaw(e.target.value)}
      onBlur={() => onChange(parseCommaList(raw))}
      onKeyDown={(e) => {
        // Pressing Enter to submit the surrounding form would otherwise
        // read `value` before `onBlur` ever fires, submitting stale state.
        if (e.key === 'Enter') onChange(parseCommaList(raw))
      }}
      className={className}
    />
  )
}
