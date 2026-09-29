import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Landmark, Wallet, ReceiptText, Database, ChevronRight,
  LogOut, Settings as SettingsIcon, X, PanelLeft, PanelLeftClose,
  Building2, Briefcase, ArrowDownLeft, HandCoins, HeartPulse, PiggyBank, UserRound, TrendingUp,
  MapPin, FolderTree, Layers, ListTree, Contact, CircleDollarSign, Tag, MapPinned, Signpost,
  UserCircle, IdCard, HardHat, FolderKanban, Package, Shield, Users, FileSpreadsheet,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { isApiEnabled } from '../config/env'
import {
  canReadDiagnostics,
  canReadMasters,
  canReadSpreadsheets,
  hasPermission,
} from '../lib/permissions'
import ConfirmDialog from './ConfirmDialog'
import PageLoadingInset from './PageLoadingInset'
import BrandMark from './BrandMark'
import GlobalSearch from './GlobalSearch'
import NotificationBell from './NotificationBell'
import BankEntryImportProgress from './BankEntryImportProgress'
import CashEntryImportProgress from './CashEntryImportProgress'
import BillImportProgress from './BillImportProgress'
import { BankEntryImportProvider } from '../context/BankEntryImportContext'
import { CashEntryImportProvider } from '../context/CashEntryImportContext'
import { BillImportProvider } from '../context/BillImportContext'
import { usePageLoading } from '../context/PageLoadingContext'

type NavNode =
  | { type: 'leaf'; to: string; label: string; icon?: ReactNode; end?: boolean }
  | { type: 'group'; label: string; icon?: ReactNode; children: NavNode[] }

const ICON = 18

const NAV: NavNode[] = [
  { type: 'leaf', to: '/', label: 'Dashboard', icon: <LayoutDashboard size={ICON} />, end: true },
  { type: 'leaf', to: '/bank', label: 'Bank Register', icon: <Landmark size={ICON} /> },
  { type: 'leaf', to: '/cash', label: 'Cash Register', icon: <Wallet size={ICON} /> },
  { type: 'leaf', to: '/bills/inward', label: 'Bill Register', icon: <ReceiptText size={ICON} /> },
  {
    type: 'group', label: 'Investor', icon: <PiggyBank size={ICON} />,
    children: [
      { type: 'leaf', to: '/investors/profiles', label: 'Investor Profile', icon: <UserRound size={ICON} /> },
      { type: 'leaf', to: '/investors/investments', label: 'Investment', icon: <TrendingUp size={ICON} /> },
    ],
  },
  { type: 'leaf', to: '/loans', label: 'Loan', icon: <HandCoins size={ICON} /> },
  {
    type: 'group', label: 'Masters', icon: <Database size={ICON} />,
    children: [
      { type: 'leaf', to: '/masters/banks', label: 'Bank', icon: <Landmark size={ICON} /> },
      { type: 'leaf', to: '/masters/partners', label: 'Partner', icon: <Contact size={ICON} /> },
      {
        type: 'group', label: 'Expense', icon: <CircleDollarSign size={ICON} />,
        children: [
          { type: 'leaf', to: '/masters/expense-categories', label: 'Expense Category', icon: <Tag size={ICON} /> },
          { type: 'leaf', to: '/masters/expense-sub-categories', label: 'Expense Sub Category', icon: <ListTree size={ICON} /> },
        ],
      },
      { type: 'leaf', to: '/masters/sites', label: 'Site', icon: <MapPinned size={ICON} /> },
      { type: 'leaf', to: '/masters/secondary-sites', label: 'Secondary Site', icon: <Signpost size={ICON} /> },
      { type: 'leaf', to: '/masters/employees', label: 'Employee', icon: <UserCircle size={ICON} /> },
      { type: 'leaf', to: '/masters/employee-categories', label: 'Employee Category', icon: <IdCard size={ICON} /> },
      { type: 'leaf', to: '/masters/vendors', label: 'Vendor (Contractor)', icon: <HardHat size={ICON} /> },
      { type: 'leaf', to: '/masters/vendor-categories', label: 'Vendor Category', icon: <FolderKanban size={ICON} /> },
      { type: 'leaf', to: '/masters/items', label: 'Item', icon: <Package size={ICON} /> },
    ],
  },
]

function withSpreadsheetNav(nodes: NavNode[], user: ReturnType<typeof useAuth>['user']): NavNode[] {
  if (!canReadSpreadsheets(user)) return nodes
  const leaf: NavNode = { type: 'leaf', to: '/excel-sheets', label: 'Excel Sheet', icon: <FileSpreadsheet size={ICON} /> }
  const mastersIdx = nodes.findIndex((n) => n.type === 'group' && n.label === 'Masters')
  if (mastersIdx < 0) return [...nodes, leaf]
  return [...nodes.slice(0, mastersIdx), leaf, ...nodes.slice(mastersIdx)]
}

function withApiNav(nodes: NavNode[], user: ReturnType<typeof useAuth>['user']): NavNode[] {
  if (!isApiEnabled()) return nodes
  const next = withSpreadsheetNav(nodes, user).map((n) => {
    if (n.type !== 'group' || n.label !== 'Masters' || !canReadMasters(user)) return n
    const phase2: NavNode[] = [
      { type: 'leaf', to: '/masters/districts', label: 'District', icon: <MapPin size={ICON} /> },
      { type: 'leaf', to: '/masters/agencies', label: 'Agency', icon: <Briefcase size={ICON} /> },
      { type: 'leaf', to: '/masters/sites', label: 'Site', icon: <MapPinned size={ICON} /> },
      { type: 'leaf', to: '/masters/secondary-sites', label: 'Secondary Site', icon: <Signpost size={ICON} /> },
      { type: 'leaf', to: '/masters/categories', label: 'Category', icon: <FolderTree size={ICON} /> },
      { type: 'leaf', to: '/masters/sub-categories', label: 'Sub Category', icon: <Layers size={ICON} /> },
    ]
    const withoutSites = n.children.filter(
      (c) => !(c.type === 'leaf' && (c.to === '/masters/sites' || c.to === '/masters/secondary-sites')),
    )
    return { ...n, children: [...withoutSites.slice(0, 1), ...phase2, ...withoutSites.slice(1)] }
  })
  if (!hasPermission(user, 'auth:manage')
    && !canReadDiagnostics(user)) {
    return next
  }
  const adminChildren: NavNode[] = []
  if (hasPermission(user, 'auth:manage')) {
    adminChildren.push(
      { type: 'leaf', to: '/masters/roles', label: 'Roles', icon: <Shield size={ICON} /> },
      { type: 'leaf', to: '/admin/users', label: 'Users', icon: <Users size={ICON} /> },
    )
  }
  if (canReadDiagnostics(user)) {
    adminChildren.push({ type: 'leaf', to: '/admin/diagnostics', label: 'Diagnostics', icon: <HeartPulse size={ICON} /> })
  }
  if (adminChildren.length === 0) return next
  const adminGroup: NavNode = {
    type: 'group',
    label: 'Admin',
    icon: <Building2 size={18} />,
    children: adminChildren,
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
  hideLabels: boolean
  onGroupClickCollapsed: (label: string) => void
}

function NavTree({ nodes, depth, expanded, toggle, pathname, onNavigate, collapsed, hideLabels, onGroupClickCollapsed }: TreeProps) {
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
              title={hideLabels ? node.label : undefined}
              className={({ isActive }) => `${isTop ? 'nav-item' : 'nav-sub'} ${isActive ? 'active' : ''}`}
            >
              {isTop ? node.icon : (node.icon ?? <span className="dot" />)}
              {!hideLabels ? <span className="nav-item__label">{node.label}</span> : null}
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
              title={hideLabels ? node.label : undefined}
            >
              {isTop ? node.icon : (node.icon ?? <span className="dot" />)}
              {!hideLabels ? <span className="nav-item__label">{node.label}</span> : null}
              {!hideLabels ? (
                <ChevronRight size={isTop ? 15 : 13} className={`nav-caret ${open ? 'open' : ''}`} />
              ) : null}
            </button>
            {open && (
              <div className="nav-group__children">
                <NavTree nodes={node.children} depth={depth + 1} expanded={expanded} toggle={toggle} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} hideLabels={hideLabels} onGroupClickCollapsed={onGroupClickCollapsed} />
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}

function Sidebar({
  open, collapsed, hideLabels, hideBrandText, resizing, onNavigate, onExpandForGroup, onClose, onResizeStart,
}: {
  open: boolean
  collapsed: boolean
  hideLabels: boolean
  hideBrandText: boolean
  resizing: boolean
  onNavigate: () => void
  onExpandForGroup: (label: string) => void
  onClose: () => void
  onResizeStart: (e: ReactPointerEvent<HTMLDivElement>) => void
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const navVisible = useMemo(() => withApiNav(NAV, user), [user])

  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => activeGroups(navVisible, location.pathname))
  const [logoutOpen, setLogoutOpen] = useState(false)
  const toggle = (label: string) => setExpanded((e) => ({ ...e, [label]: !e[label] }))

  const doLogout = () => {
    setLogoutOpen(false)
    void logout().finally(() => navigate('/login'))
  }

  return (
    <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'sidebar--collapsed' : ''} ${hideLabels ? 'sidebar--hide-labels' : ''} ${hideBrandText ? 'sidebar--hide-brand' : ''} ${resizing ? 'sidebar--resizing' : ''}`}>
      <div className="sidebar__brand">
        <BrandMark className="brand__mark" />
        {!hideBrandText ? (
          <div className="brand__text">
            <div className="brand__name">Fin<span>ERP</span></div>
          </div>
        ) : null}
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
          onNavigate={onNavigate} collapsed={collapsed} hideLabels={hideLabels}
          onGroupClickCollapsed={(label) => { onExpandForGroup(label); setExpanded((e) => ({ ...e, [label]: true })) }}
        />
      </nav>

      <div className="sidebar__footer">
        <NavLink to="/settings" onClick={onNavigate} title={hideLabels ? 'Settings' : undefined} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <SettingsIcon size={18} />
          {!hideLabels ? <span className="nav-item__label">Settings</span> : null}
        </NavLink>

        <div className="sidebar__divider" />

        <div className="user-chip">
          <div className="user-chip__avatar">{(user?.name ?? 'A').slice(0, 1).toUpperCase()}</div>
          {!hideLabels ? (
            <div className="user-chip__meta">
              <div className="user-chip__name">{user?.name ?? 'Admin'}</div>
              <div className="user-chip__role">{user?.role ?? 'admin'}</div>
            </div>
          ) : null}
          <button className="icon-btn-dark" title="Logout" onClick={() => setLogoutOpen(true)}>
            <LogOut size={16} />
          </button>
        </div>
      </div>

      <div
        className="sidebar__resize"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        onPointerDown={onResizeStart}
      />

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
  { match: (p) => p.startsWith('/bank/imports'), title: 'Bank Import History', subtitle: 'Excel import jobs for bank entries', icon: <Landmark size={18} /> },
  { match: (p) => p.startsWith('/bank'), title: 'Bank Register', subtitle: 'Bank register — credits & debits', icon: <Landmark size={18} /> },
  { match: (p) => p.startsWith('/cash/imports'), title: 'Cash Import History', subtitle: 'Excel import jobs for cash entries', icon: <Wallet size={18} /> },
  { match: (p) => p.startsWith('/cash'), title: 'Cash Register', subtitle: 'Cash register — received & paid', icon: <Wallet size={18} /> },
  { match: (p) => p.startsWith('/bills/inward'), title: 'Bill Register', subtitle: 'Bills taken — track receivable & settlements', icon: <ArrowDownLeft size={18} /> },
  { match: (p) => p.startsWith('/admin/users'), title: 'Users', subtitle: 'User administration', icon: <Users size={ICON} /> },
  { match: (p) => p.startsWith('/admin/diagnostics'), title: 'Diagnostics', subtitle: 'Application health & backend status', icon: <HeartPulse size={ICON} /> },
  { match: (p) => p.startsWith('/masters/banks'), title: 'Bank Master', subtitle: 'Bank accounts used on the bank register', icon: <Landmark size={ICON} /> },
  { match: (p) => p.startsWith('/masters/districts'), title: 'District Master', subtitle: 'Districts used for agency grouping', icon: <MapPin size={ICON} /> },
  { match: (p) => p.startsWith('/masters/agencies'), title: 'Agency Master', subtitle: 'Parties / agencies used across bills and reports', icon: <Briefcase size={ICON} /> },
  { match: (p) => p.startsWith('/masters/sub-categories'), title: 'Sub Category Master', subtitle: 'Detailed breakdown under each category', icon: <Layers size={ICON} /> },
  { match: (p) => p.startsWith('/masters/categories'), title: 'Category Master', subtitle: 'Income & expense categories for registers', icon: <FolderTree size={ICON} /> },
  { match: (p) => p.startsWith('/masters/partners'), title: 'Partner Master', subtitle: 'Business partners and contacts', icon: <Contact size={ICON} /> },
  { match: (p) => p.startsWith('/masters/expense-sub-categories'), title: 'Expense Sub Category Master', subtitle: 'Sub-types under expense categories', icon: <ListTree size={ICON} /> },
  { match: (p) => p.startsWith('/masters/expense-categories'), title: 'Expense Category Master', subtitle: 'Top-level expense classification', icon: <Tag size={ICON} /> },
  { match: (p) => p.startsWith('/masters/secondary-sites'), title: 'Secondary Site Master', subtitle: 'Sub-locations linked to main sites', icon: <Signpost size={ICON} /> },
  { match: (p) => p.startsWith('/masters/sites'), title: 'Site Master', subtitle: 'Main sites and camps', icon: <MapPinned size={ICON} /> },
  { match: (p) => p.startsWith('/masters/employee-categories'), title: 'Employee Category Master', subtitle: 'Employee role and type groups', icon: <IdCard size={ICON} /> },
  { match: (p) => p.startsWith('/masters/employees'), title: 'Employee Master', subtitle: 'Staff and payroll references', icon: <UserCircle size={ICON} /> },
  { match: (p) => p.startsWith('/masters/vendor-categories'), title: 'Vendor Category Master', subtitle: 'Vendor type classification', icon: <FolderKanban size={ICON} /> },
  { match: (p) => p.startsWith('/masters/vendors'), title: 'Vendor (Contractor) Master', subtitle: 'Contractors and suppliers', icon: <HardHat size={ICON} /> },
  { match: (p) => p.startsWith('/masters/items'), title: 'Item Master', subtitle: 'Materials and bill line items', icon: <Package size={ICON} /> },
  { match: (p) => p.startsWith('/masters/roles'), title: 'Roles Master', subtitle: 'User roles and permissions', icon: <Shield size={ICON} /> },
  { match: (p) => p.startsWith('/masters'), title: 'Masters', subtitle: 'Reference data that drives every transaction', icon: <Database size={ICON} /> },
  { match: (p) => p.startsWith('/investors/profiles'), title: 'Investor Profile', subtitle: 'Investor master information', icon: <UserRound size={ICON} /> },
  { match: (p) => p.startsWith('/investors/investments'), title: 'Investment', subtitle: 'Investments, payments & profit tracking', icon: <TrendingUp size={ICON} /> },
  { match: (p) => p.startsWith('/investors'), title: 'Investor', subtitle: 'Investors and investments', icon: <PiggyBank size={ICON} /> },
  { match: (p) => p.startsWith('/loans'), title: 'Loan', subtitle: 'Loans taken and given', icon: <HandCoins size={18} /> },
  { match: (p) => p.startsWith('/settings'), title: 'Settings', subtitle: 'System configuration', icon: <SettingsIcon size={18} /> },
  { match: (p) => p.startsWith('/excel-sheets'), title: 'Excel Sheet', subtitle: 'Spreadsheets with formulas, sharing and Excel import/export', icon: <FileSpreadsheet size={ICON} /> },
]

const FLUSH_ROUTE = /^\/excel-sheets\/[^/]+/

function Topbar({ onMenu, open }: { onMenu: () => void; open: boolean }) {
  const { pathname } = useLocation()
  const meta = TITLES.find((t) => t.match(pathname)) ?? TITLES[0]
  return (
    <header className="topbar">
      <div className="topbar__main">
        <button
          type="button"
          className="icon-btn topbar__menu"
          onClick={onMenu}
          aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-expanded={open}
          title={open ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {open ? <PanelLeftClose size={18} aria-hidden /> : <PanelLeft size={18} aria-hidden />}
        </button>
        <div className="topbar__meta">
          <div className="topbar__title">{meta.title}</div>
          <div className="topbar__subtitle">{meta.subtitle}</div>
        </div>
        <div className="topbar__actions">
          <div className="topbar__search">
            <GlobalSearch />
          </div>
          <NotificationBell />
        </div>
      </div>
    </header>
  )
}

const COLLAPSE_KEY = 'finerp_sidebar_collapsed'
const WIDTH_KEY = 'finerp_sidebar_width'
const SIDEBAR_WIDTH_MIN = 280
const SIDEBAR_WIDTH_MAX = 420

const LABEL_HIDE_DELAY_MS = 150
const BRAND_HIDE_DELAY_MS = LABEL_HIDE_DELAY_MS

function readStoredSidebarWidth(): number {
  try {
    const raw = localStorage.getItem(WIDTH_KEY)
    const n = raw ? Number(raw) : SIDEBAR_WIDTH_MIN
    if (!Number.isFinite(n)) return SIDEBAR_WIDTH_MIN
    return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(n)))
  } catch {
    return SIDEBAR_WIDTH_MIN
  }
}

export default function Layout({ children }: { children: ReactNode }) {
  const { pageLoading } = usePageLoading()
  const { pathname } = useLocation()
  const flushContent = FLUSH_ROUTE.test(pathname)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [hideLabels, setHideLabels] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [hideBrandText, setHideBrandText] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [sidebarWidth, setSidebarWidth] = useState(readStoredSidebarWidth)
  const [resizing, setResizing] = useState(false)
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches,
  )
  const [canResizeSidebar, setCanResizeSidebar] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1025px)').matches,
  )
  const resizeStartX = useRef(0)
  const resizeStartWidth = useRef(SIDEBAR_WIDTH_MIN)

  useEffect(() => { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0') }, [collapsed])
  useEffect(() => { localStorage.setItem(WIDTH_KEY, String(sidebarWidth)) }, [sidebarWidth])

  useEffect(() => {
    if (!collapsed) {
      setHideLabels(false)
      return
    }
    if (hideLabels) return
    const id = window.setTimeout(() => setHideLabels(true), LABEL_HIDE_DELAY_MS)
    return () => clearTimeout(id)
  }, [collapsed, hideLabels])

  useEffect(() => {
    if (!collapsed) {
      setHideBrandText(false)
      return
    }
    if (hideBrandText) return
    const id = window.setTimeout(() => setHideBrandText(true), BRAND_HIDE_DELAY_MS)
    return () => clearTimeout(id)
  }, [collapsed, hideBrandText])

  useEffect(() => {
    const mqMobile = window.matchMedia('(max-width: 720px)')
    const mqDesktop = window.matchMedia('(min-width: 1025px)')
    const sync = () => {
      setIsMobile(mqMobile.matches)
      setCanResizeSidebar(mqDesktop.matches)
    }
    sync()
    mqMobile.addEventListener('change', sync)
    mqDesktop.addEventListener('change', sync)
    return () => {
      mqMobile.removeEventListener('change', sync)
      mqDesktop.removeEventListener('change', sync)
    }
  }, [])

  const onResizeStart = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canResizeSidebar || collapsed) return
    e.preventDefault()
    resizeStartX.current = e.clientX
    resizeStartWidth.current = sidebarWidth
    setResizing(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }, [canResizeSidebar, collapsed, sidebarWidth])

  useEffect(() => {
    if (!resizing) return

    const onMove = (e: PointerEvent) => {
      const delta = e.clientX - resizeStartX.current
      const next = Math.min(
        SIDEBAR_WIDTH_MAX,
        Math.max(SIDEBAR_WIDTH_MIN, Math.round(resizeStartWidth.current + delta)),
      )
      setSidebarWidth(next)
    }
    const onUp = () => setResizing(false)

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    const prevCursor = document.body.style.cursor
    const prevSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevSelect
    }
  }, [resizing])

  // The topbar button: on desktop it collapses/expands the sidebar;
  // on mobile (off-canvas) it opens/closes the drawer.
  const handleMenu = () => {
    if (isMobile) setMobileOpen((o) => !o)
    else setCollapsed((c) => !c)
  }

  const menuOpen = isMobile ? mobileOpen : !collapsed
  const sidebarCollapsed = isMobile ? false : collapsed
  const sidebarHideLabels = isMobile ? false : hideLabels
  const sidebarHideBrandText = isMobile ? false : hideBrandText

  const shell = (
    <div
      className="app-shell"
      style={{ ['--sidebar-width' as string]: `${sidebarWidth}px` }}
    >
      <Sidebar
        open={mobileOpen}
        collapsed={sidebarCollapsed}
        hideLabels={sidebarHideLabels}
        hideBrandText={sidebarHideBrandText}
        resizing={resizing}
        onNavigate={() => setMobileOpen(false)}
        onExpandForGroup={() => setCollapsed(false)}
        onClose={() => setMobileOpen(false)}
        onResizeStart={onResizeStart}
      />
      <div className="main">
        <Topbar onMenu={handleMenu} open={menuOpen} />
        <div className={`content${flushContent ? ' content--flush' : ''}`}>{children}</div>
      </div>
      {pageLoading && <PageLoadingInset fullscreen />}
      {isApiEnabled() && <BankEntryImportProgress />}
      {isApiEnabled() && <CashEntryImportProgress />}
      {isApiEnabled() && <BillImportProgress />}
    </div>
  )

  if (!isApiEnabled()) return shell

  return (
    <BankEntryImportProvider>
      <CashEntryImportProvider>
        <BillImportProvider>{shell}</BillImportProvider>
      </CashEntryImportProvider>
    </BankEntryImportProvider>
  )
}
