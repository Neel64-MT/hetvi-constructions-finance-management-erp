import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Landmark, Wallet, ReceiptText, Database, ChevronRight,
  LogOut, Settings as SettingsIcon, X,
  Building2, ArrowDownLeft, ArrowUpRight, Handshake, HandCoins,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { extendedModulesEnabled } from '../config/features'
import { isApiEnabled } from '../config/env'
import { canReadMasters, hasPermission } from '../lib/permissions'
import ConfirmDialog from './ConfirmDialog'

type NavNode =
  | { type: 'leaf'; to: string; label: string; icon?: ReactNode; end?: boolean }
  | { type: 'group'; label: string; icon?: ReactNode; children: NavNode[] }

const NAV: NavNode[] = [
  { type: 'leaf', to: '/', label: 'Dashboard', icon: <LayoutDashboard size={18} />, end: true },
  { type: 'leaf', to: '/bank', label: 'Manage Bank', icon: <Landmark size={18} /> },
  { type: 'leaf', to: '/cash', label: 'Manage Cash', icon: <Wallet size={18} /> },
  {
    type: 'group', label: 'Bill Management', icon: <ReceiptText size={18} />,
    children: [
      { type: 'leaf', to: '/bills/inward', label: 'Bill Inward' },
      { type: 'leaf', to: '/bills/outward', label: 'Bill Outward' },
    ],
  },
  {
    type: 'group', label: 'Masters', icon: <Database size={18} />,
    children: [
      { type: 'leaf', to: '/masters/banks', label: 'Bank' },
      {
        type: 'group', label: 'Income',
        children: [
          { type: 'leaf', to: '/masters/income-categories', label: 'Income Category' },
          { type: 'leaf', to: '/masters/income-sub-categories', label: 'Income Sub Category' },
        ],
      },
      {
        type: 'group', label: 'Expense',
        children: [
          { type: 'leaf', to: '/masters/expense-categories', label: 'Expense Category' },
          { type: 'leaf', to: '/masters/expense-sub-categories', label: 'Expense Sub Category' },
        ],
      },
      { type: 'leaf', to: '/masters/sites', label: 'Site' },
      { type: 'leaf', to: '/masters/employees', label: 'Employee' },
      { type: 'leaf', to: '/masters/employee-categories', label: 'Employee Category' },
      { type: 'leaf', to: '/masters/vendors', label: 'Vendor (Contractor)' },
      { type: 'leaf', to: '/masters/vendor-categories', label: 'Vendor Category' },
      { type: 'leaf', to: '/masters/items', label: 'Item' },
    ],
  },
  {
    type: 'group', label: 'Investor', icon: <Handshake size={18} />,
    children: [
      { type: 'leaf', to: '/investors/profiles', label: 'Investor Profile' },
      { type: 'leaf', to: '/investors/investments', label: 'Investment' },
    ],
  },
  { type: 'leaf', to: '/loans', label: 'Loan', icon: <HandCoins size={18} /> },
]

function filterNav(nodes: NavNode[]): NavNode[] {
  if (extendedModulesEnabled()) return nodes
  return nodes.filter((n) => {
    if (n.type === 'leaf') return n.to !== '/loans'
    if (n.label === 'Investor') return false
    return true
  })
}

function withApiNav(nodes: NavNode[], user: ReturnType<typeof useAuth>['user']): NavNode[] {
  if (!isApiEnabled()) return nodes
  const next = nodes.map((n) => {
    if (n.type !== 'group' || n.label !== 'Masters' || !canReadMasters(user)) return n
    const phase2: NavNode[] = [
      { type: 'leaf', to: '/masters/districts', label: 'District' },
      { type: 'leaf', to: '/masters/agencies', label: 'Agency' },
      { type: 'leaf', to: '/masters/categories', label: 'Category' },
      { type: 'leaf', to: '/masters/sub-categories', label: 'Sub Category' },
    ]
    return { ...n, children: [...n.children.slice(0, 1), ...phase2, ...n.children.slice(1)] }
  })
  if (!hasPermission(user, 'auth:manage')) return next
  const adminGroup: NavNode = {
    type: 'group',
    label: 'Admin',
    icon: <Building2 size={18} />,
    children: [
      { type: 'leaf', to: '/masters/roles', label: 'Roles' },
      { type: 'leaf', to: '/admin/users', label: 'Users' },
    ],
  }
  const mastersIdx = next.findIndex((n) => n.type === 'group' && n.label === 'Masters')
  if (mastersIdx < 0) return [...next, adminGroup]
  return [...next.slice(0, mastersIdx + 1), adminGroup, ...next.slice(mastersIdx + 1)]
}

function collectPaths(node: NavNode): string[] {
  return node.type === 'leaf' ? [node.to] : node.children.flatMap(collectPaths)
}
function nodeActive(node: NavNode, pathname: string): boolean {
  return collectPaths(node).some((p) => (p === '/' ? pathname === '/' : pathname.startsWith(p)))
}
function activeGroups(nodes: NavNode[], pathname: string, acc: Record<string, boolean> = {}) {
  for (const n of nodes) {
    if (n.type === 'group') { acc[n.label] = nodeActive(n, pathname); activeGroups(n.children, pathname, acc) }
  }
  return acc
}

interface TreeProps {
  nodes: NavNode[]
  depth: number
  expanded: Record<string, boolean>
  toggle: (label: string) => void
  pathname: string
  onNavigate: () => void
  collapsed: boolean
  onGroupClickCollapsed: (label: string) => void
}

function NavTree({ nodes, depth, expanded, toggle, pathname, onNavigate, collapsed, onGroupClickCollapsed }: TreeProps) {
  const isTop = depth === 0
  return (
    <>
      {nodes.map((node) => {
        if (node.type === 'leaf') {
          return (
            <NavLink
              key={node.to}
              to={node.to}
              end={node.end}
              onClick={onNavigate}
              title={collapsed ? node.label : undefined}
              className={({ isActive }) => `${isTop ? 'nav-item' : 'nav-sub'} ${isActive ? 'active' : ''}`}
            >
              {isTop ? node.icon : <span className="dot" />}
              <span className="nav-item__label">{node.label}</span>
            </NavLink>
          )
        }
        const open = !!expanded[node.label]
        const active = nodeActive(node, pathname)
        const onClick = () => (collapsed && isTop ? onGroupClickCollapsed(node.label) : toggle(node.label))
        return (
          <div key={node.label} className="nav-group">
            <button
              className={`${isTop ? 'nav-item' : 'nav-sub nav-sub--group'} ${active ? 'active' : ''}`}
              onClick={onClick}
              title={collapsed ? node.label : undefined}
            >
              {isTop ? node.icon : <span className="dot" />}
              <span className="nav-item__label">{node.label}</span>
              <ChevronRight size={isTop ? 15 : 13} className={`nav-caret ${open ? 'open' : ''}`} />
            </button>
            {open && !collapsed && (
              <div className="nav-group__children">
                <NavTree nodes={node.children} depth={depth + 1} expanded={expanded} toggle={toggle} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} onGroupClickCollapsed={onGroupClickCollapsed} />
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}

function Sidebar({
  open, collapsed, onNavigate, onExpandForGroup, onClose,
}: {
  open: boolean
  collapsed: boolean
  onNavigate: () => void
  onExpandForGroup: (label: string) => void
  onClose: () => void
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const navVisible = useMemo(() => withApiNav(filterNav(NAV), user), [user])

  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => activeGroups(navVisible, location.pathname))
  const [logoutOpen, setLogoutOpen] = useState(false)
  const toggle = (label: string) => setExpanded((e) => ({ ...e, [label]: !e[label] }))

  const doLogout = () => {
    setLogoutOpen(false)
    void logout().finally(() => navigate('/login'))
  }

  return (
    <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'sidebar--collapsed' : ''}`}>
      <div className="sidebar__brand">
        <img className="brand__mark" src="/brand-logo.svg" alt="FinERP" />
        <div className="brand__text">
          <div className="brand__name">Fin<span>ERP</span></div>
          <div className="brand__subtitle">Hetvi Constructions Ltd.</div>
        </div>
        <button
          type="button"
          className="icon-btn-dark sidebar__close"
          onClick={onClose}
          aria-label="Close sidebar"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="sidebar__nav">
        <NavTree
          nodes={navVisible} depth={0} expanded={expanded} toggle={toggle} pathname={location.pathname}
          onNavigate={onNavigate} collapsed={collapsed}
          onGroupClickCollapsed={(label) => { onExpandForGroup(label); setExpanded((e) => ({ ...e, [label]: true })) }}
        />
      </nav>

      <div className="sidebar__footer">
        <NavLink to="/settings" onClick={onNavigate} title={collapsed ? 'Settings' : undefined} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <SettingsIcon size={18} />
          <span className="nav-item__label">Settings</span>
        </NavLink>

        <div className="sidebar__divider" />

        <div className="user-chip">
          <div className="user-chip__avatar">{(user?.name ?? 'A').slice(0, 1).toUpperCase()}</div>
          {!collapsed && (
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-chip__name">{user?.name ?? 'Admin'}</div>
              <div className="user-chip__role">{user?.role ?? 'admin'}</div>
            </div>
          )}
          <button className="icon-btn-dark" title="Logout" onClick={() => setLogoutOpen(true)}>
            <LogOut size={16} />
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Log out?"
        message="You'll be returned to the login screen. Any unsaved form input will be lost."
        confirmLabel="Logout"
        onConfirm={doLogout}
        onCancel={() => setLogoutOpen(false)}
      />
    </aside>
  )
}

const TITLES: { match: (p: string) => boolean; title: string; subtitle: string; icon: ReactNode }[] = [
  { match: (p) => p === '/', title: 'Dashboard', subtitle: 'Financial overview across bank, cash & bills', icon: <LayoutDashboard size={18} /> },
  { match: (p) => p.startsWith('/bank'), title: 'Manage Bank', subtitle: 'Bank register — credits & debits', icon: <Landmark size={18} /> },
  { match: (p) => p.startsWith('/cash'), title: 'Manage Cash', subtitle: 'Cash register — received & paid', icon: <Wallet size={18} /> },
  { match: (p) => p.startsWith('/bills/inward'), title: 'Bill Inward', subtitle: 'Bills taken — track receivable & settlements', icon: <ArrowDownLeft size={18} /> },
  { match: (p) => p.startsWith('/bills/outward'), title: 'Bill Outward', subtitle: 'Bills given — track payable & settlements', icon: <ArrowUpRight size={18} /> },
  { match: (p) => p.startsWith('/admin/users'), title: 'Users', subtitle: 'User administration', icon: <Building2 size={18} /> },
  { match: (p) => p.startsWith('/masters'), title: 'Masters', subtitle: 'Reference data that drives every transaction', icon: <Building2 size={18} /> },
  { match: (p) => p.startsWith('/investors/profiles'), title: 'Investor Profile', subtitle: 'Investor master information', icon: <Handshake size={18} /> },
  { match: (p) => p.startsWith('/investors/investments'), title: 'Investment', subtitle: 'Investments, payments & profit tracking', icon: <Handshake size={18} /> },
  { match: (p) => p.startsWith('/investors'), title: 'Investor', subtitle: 'Investors and investments', icon: <Handshake size={18} /> },
  { match: (p) => p.startsWith('/loans'), title: 'Loan', subtitle: 'Loans taken and given', icon: <HandCoins size={18} /> },
  { match: (p) => p.startsWith('/settings'), title: 'Settings', subtitle: 'System configuration', icon: <SettingsIcon size={18} /> },
]

function Topbar({ onMenu, open }: { onMenu: () => void; open: boolean }) {
  const { pathname } = useLocation()
  const meta = TITLES.find((t) => t.match(pathname)) ?? TITLES[0]
  return (
    <header className="topbar">
      <div className="row">
        <button
          className={`icon-btn sidebar-toggle ${open ? 'is-open' : ''}`}
          onClick={onMenu}
          style={{ marginRight: 4 }}
          aria-label={open ? 'Close sidebar' : 'Open sidebar'}
          aria-expanded={open}
        >
          <span className="sidebar-toggle__bars" aria-hidden>
            <span />
            <span />
            <span />
          </span>
        </button>
        <div>
          <div className="topbar__title">{meta.title}</div>
          <div className="topbar__subtitle">{meta.subtitle}</div>
        </div>
      </div>
    </header>
  )
}

const COLLAPSE_KEY = 'finerp_sidebar_collapsed'

export default function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches,
  )

  useEffect(() => { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0') }, [collapsed])

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 720px)')
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  // The topbar button: on desktop it collapses/expands the sidebar;
  // on mobile (off-canvas) it opens/closes the drawer.
  const handleMenu = () => {
    if (isMobile) setMobileOpen((o) => !o)
    else setCollapsed((c) => !c)
  }

  const menuOpen = isMobile ? mobileOpen : !collapsed

  return (
    <div className="app-shell">
      <Sidebar
        open={mobileOpen}
        collapsed={isMobile ? false : collapsed}
        onNavigate={() => setMobileOpen(false)}
        onExpandForGroup={() => setCollapsed(false)}
        onClose={() => setMobileOpen(false)}
      />
      <div className="main">
        <Topbar onMenu={handleMenu} open={menuOpen} />
        <div className="content">{children}</div>
      </div>
    </div>
  )
}
