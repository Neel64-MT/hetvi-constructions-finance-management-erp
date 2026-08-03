import { useState, type ReactNode } from 'react'
import { ChevronDown, Filter } from 'lucide-react'

interface Props {
  children: ReactNode
  defaultCollapsed?: boolean
  activeFilterCount?: number
  title?: string
}

export default function CollapsibleFilterPanel({
  children,
  defaultCollapsed = true,
  activeFilterCount = 0,
  title = 'Filters',
}: Props) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)

  return (
    <div className="card filter-panel" style={{ marginBottom: 16 }}>
      <button
        type="button"
        className="filter-panel__head"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
      >
        <span className="filter-panel__title">
          <Filter size={15} />
          {title}
          {activeFilterCount > 0 && (
            <span className="chip">{activeFilterCount} active</span>
          )}
        </span>
        <ChevronDown
          size={16}
          className={`filter-panel__chevron${collapsed ? '' : ' filter-panel__chevron--open'}`}
        />
      </button>
      {!collapsed && (
        <div className="card__body filter-panel__body">
          {children}
        </div>
      )}
    </div>
  )
}
