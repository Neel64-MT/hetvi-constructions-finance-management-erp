import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { SheetDto } from '../../../api/excelSheetTypes'
import GridContextMenu, { type MenuEntry } from './GridContextMenu'

interface Props {
  sheets: SheetDto[]
  activeId: string
  canEdit: boolean
  onSelect: (id: string) => void
  onAdd: () => void
  onRename: (sheet: SheetDto, name: string) => void
  onDuplicate: (sheet: SheetDto) => void
  onDelete: (sheet: SheetDto) => void
  onMove: (sheet: SheetDto, position: number) => void
}

export function sheetNameError(name: string, sheets: SheetDto[], selfId?: string): string | null {
  const n = name.trim()
  if (!n) return 'Sheet name is required'
  if (n.length > 31) return 'Sheet name must be 31 characters or fewer'
  if (/[:\\/?*[\]]/.test(n)) return 'Sheet name cannot contain : \\ / ? * [ ]'
  if (n.startsWith("'") || n.endsWith("'")) return 'Sheet name cannot start or end with an apostrophe'
  if (sheets.some((s) => s.id !== selfId && s.name.toLowerCase() === n.toLowerCase())) return 'A sheet with this name already exists'
  return null
}

export default function SheetTabs({ sheets, activeId, canEdit, onSelect, onAdd, onRename, onDuplicate, onDelete, onMove }: Props) {
  const [renaming, setRenaming] = useState<{ id: string; value: string; error: string | null } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; sheet: SheetDto } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ordered = [...sheets].sort((a, b) => a.position - b.position)

  useEffect(() => {
    if (renaming) inputRef.current?.select()
  }, [renaming?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- select once when rename starts

  const commitRename = () => {
    if (!renaming) return
    const sheet = sheets.find((s) => s.id === renaming.id)
    if (!sheet) return setRenaming(null)
    const error = sheetNameError(renaming.value, sheets, sheet.id)
    if (error) return setRenaming({ ...renaming, error })
    if (renaming.value.trim() !== sheet.name) onRename(sheet, renaming.value.trim())
    setRenaming(null)
  }

  const menuItems = (sheet: SheetDto): MenuEntry[] => {
    const idx = ordered.findIndex((s) => s.id === sheet.id)
    return [
      { label: 'Rename', disabled: !canEdit, onSelect: () => setRenaming({ id: sheet.id, value: sheet.name, error: null }) },
      { label: 'Duplicate', disabled: !canEdit, onSelect: () => onDuplicate(sheet) },
      'sep',
      { label: 'Move left', disabled: !canEdit || idx <= 0, onSelect: () => onMove(sheet, idx - 1) },
      { label: 'Move right', disabled: !canEdit || idx >= ordered.length - 1, onSelect: () => onMove(sheet, idx + 1) },
      'sep',
      { label: 'Delete', danger: true, disabled: !canEdit || ordered.length <= 1, onSelect: () => onDelete(sheet) },
    ]
  }

  return (
    <div className="xs-tabs">
      {canEdit && (
        <button type="button" className="xs-tabs__add" title="Add sheet" aria-label="Add sheet" onClick={onAdd}>
          <Plus size={16} />
        </button>
      )}
      <div className="xs-tabs__list" role="tablist" aria-label="Sheets">
        {ordered.map((s) =>
          renaming?.id === s.id ? (
            <span key={s.id} className="xs-tab is-active xs-tab--editing">
              <input
                ref={inputRef}
                className="xs-tab__input"
                value={renaming.value}
                maxLength={31}
                aria-label="Sheet name"
                aria-invalid={!!renaming.error}
                title={renaming.error ?? undefined}
                onChange={(e) => setRenaming({ ...renaming, value: e.target.value, error: null })}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename()
                  if (e.key === 'Escape') setRenaming(null)
                }}
              />
              {renaming.error && <span className="xs-tab__error" role="alert">{renaming.error}</span>}
            </span>
          ) : (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === activeId}
              className={`xs-tab${s.id === activeId ? ' is-active' : ''}`}
              onClick={() => onSelect(s.id)}
              onDoubleClick={() => canEdit && setRenaming({ id: s.id, value: s.name, error: null })}
              onContextMenu={(e) => {
                e.preventDefault()
                setMenu({ x: e.clientX, y: e.clientY, sheet: s })
              }}
            >
              {s.name}
            </button>
          ),
        )}
      </div>
      {menu && <GridContextMenu x={menu.x} y={menu.y - 10} items={menuItems(menu.sheet)} onClose={() => setMenu(null)} />}
    </div>
  )
}
