import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { CellFormat } from '../../../api/excelSheetTypes'

interface Props {
  text: string
  autoFocus: boolean
  left: number
  top: number
  minWidth: number
  minHeight: number
  format: CellFormat | null
  onChange: (text: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void
}

const CHAR_PX = 7.4

export default function CellEditor({ text, autoFocus, left, top, minWidth, minHeight, format, onChange, onKeyDown }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !autoFocus) return
    el.focus({ preventScroll: true })
    const end = el.value.length
    el.setSelectionRange(end, end)
  }, [autoFocus])

  const lines = text.split('\n')
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0)
  const width = Math.max(minWidth, Math.min(560, Math.ceil(longest * CHAR_PX) + 18))
  const height = Math.max(minHeight, Math.min(320, lines.length * 18 + 6))

  return (
    <textarea
      ref={ref}
      className="xs-editor-input"
      aria-label="Cell editor"
      spellCheck={false}
      value={text}
      style={{
        left,
        top,
        width,
        height,
        fontWeight: format?.b ? 700 : undefined,
        fontStyle: format?.i ? 'italic' : undefined,
        fontSize: format?.fs ? `${Math.round((format.fs * 4) / 3)}px` : undefined,
        color: format?.fc,
        background: format?.bg ?? '#fff',
      }}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  )
}
