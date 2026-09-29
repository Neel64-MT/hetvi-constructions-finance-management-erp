import { useEffect, useState, type KeyboardEvent } from 'react'
import { SquareFunction } from 'lucide-react'

interface Props {
  address: string
  text: string
  editing: boolean
  readOnly: boolean
  onFocusEdit: () => void
  onChange: (text: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  onNavigate: (ref: string) => boolean
}

export default function FormulaBar({ address, text, editing, readOnly, onFocusEdit, onChange, onKeyDown, onNavigate }: Props) {
  const [nameBox, setNameBox] = useState(address)
  useEffect(() => setNameBox(address), [address])

  return (
    <div className="xs-formula-bar">
      <input
        className="xs-name-box"
        aria-label="Cell reference (type a reference like B12 and press Enter to jump)"
        value={nameBox}
        onChange={(e) => setNameBox(e.target.value.toUpperCase())}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (!onNavigate(nameBox)) setNameBox(address)
          } else if (e.key === 'Escape') {
            setNameBox(address)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        onBlur={() => setNameBox(address)}
      />
      <span className="xs-formula-bar__fx" aria-hidden>
        <SquareFunction size={16} />
      </span>
      <input
        className={`xs-formula-input${editing ? ' is-editing' : ''}`}
        aria-label="Formula bar"
        spellCheck={false}
        value={text}
        readOnly={readOnly}
        onFocus={() => {
          if (!readOnly) onFocusEdit()
        }}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}
