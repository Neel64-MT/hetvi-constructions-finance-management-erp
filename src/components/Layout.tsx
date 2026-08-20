import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Landmark, Wallet, ReceiptText, Database, ChevronRight,
  LogOut, Settings as SettingsIcon, X,
  Building2, Briefcase, ArrowDownLeft, Handshake, HandCoins, ScrollText, Activity, HeartPulse,
  MapPin, FolderTree, Layers, Contact, CircleDollarSign, Tag, Tags, MapPinned, Signpost,
  UserCircle, IdCard, HardHat, FolderKanban, Package, Shield,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { isApiEnabled } from '../config/env'
import {
  canReadActivity,
  canReadAudit,
  canReadDiagnostics,
  canReadMasters,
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
    type: 'group', label: 'Masters', icon: <Database size={ICON} />,
    children: [
      { type: 'leaf', to: '/masters/banks', label: 'Bank', icon: <Landmark size={ICON} /> },
      { type: 'leaf', to: '/masters/partners', label: 'Partner', icon: <Contact size={ICON} /> },
      {
        type: 'group', label: 'Expense', icon: <CircleDollarSign size={ICON} />,
        children: [
          { type: 'leaf', to: '/masters/expense-categories', label: 'Expense Category', icon: <Tag size={ICON} /> },
          { type: 'leaf', to: '/masters/expense-sub-categories', label: 'Expense Sub Category', icon: <Tags size={ICON} /> },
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
  {
    type: 'group', label: 'Investor', icon: <Handshake size={ICON} />,
    children: [
      { type: 'leaf', to: '/investors/profiles', label: 'Investor Profile' },
      { type: 'leaf', to: '/investors/investments', label: 'Investment' },
    ],
  },
  { type: 'leaf', to: '/loans', label: 'Loan', icon: <HandCoins size={ICON} /> },
]

function withApiNav(nodes: NavNode[], user: ReturnType<typeof useAuth>['user']): NavNode[] {
  if (!isApiEnabled()) return nodes
  const next = nodes.map((n) => {
    if (n.type !== 'group' || n.label !== 'Masters' || !canReadMasters(user)) return n
    const phase2: NavNode[] = [
      { type: 'leaf', to: '/masters/districts', label: 'District', icon: <MapPin size={ICON} /> },
      { type: 'leaf', to: '/masters/agencies', label: 'Agency', icon: <Briefcase size={ICON} /> },
      { type: 'leaf', to: '/masters/categories', label: 'Category', icon: <FolderTree size={ICON} /> },
      { type: 'leaf', to: '/masters/sub-categories', label: 'Sub Category', icon: <Layers size={ICON} /> },
    ]
    return { ...n, children: [...n.children.slice(0, 1), ...phase2, ...n.children.slice(1)] }
  })
  if (!hasPermission(user, 'auth:manage')
    && !canReadAudit(user)
    && !canReadActivity(user)
    && !canReadDiagnostics(user)) {
    return next
  }
  const adminChildren: NavNode[] = []
  if (hasPermission(user, 'auth:manage')) {
    adminChildren.push(
      { type: 'leaf', to: '/masters/roles', label: 'Roles', icon: <Shield size={ICON} /> },
      { type: 'leaf', to: '/admin/users', label: 'Users' },
    )
  }
  if (canReadAudit(user)) {
    adminChildren.push({ type: 'leaf', to: '/admin/audit-trail', label: 'Audit Trail' })
  }
  if (canReadActivity(user)) {
    adminChildren.push({ type: 'leaf', to: '/admin/activity-logs', label: 'Activity Logs' })
  }
  if (canReadDiagnostics(user)) {
    adminChildren.push({ type: 'leaf', to: '/admin/diagnostics', label: 'Diagnostics' })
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
  open, collapsed, hideLabels, hideBrandText, onNavigate, onExpandForGroup, onClose,
}: {
  open: boolean
  collapsed: boolean
  hideLabels: boolean
  hideBrandText: boolean
  onNavigate: () => void
  onExpandForGroup: (label: string) => void
  onClose: () => void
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
    <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'sidebar--collapsed' : ''} ${hideLabels ? 'sidebar--hide-labels' : ''} ${hideBrandText ? 'sidebar--hide-brand' : ''}`}>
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
  { match: (p) => p.startsWith('/admin/users'), title: 'Users', subtitle: 'User administration', icon: <Building2 size={18} /> },
  { match: (p) => p.startsWith('/admin/audit-trail'), title: 'Audit Trail', subtitle: 'Data change history', icon: <ScrollText size={18} /> },
  { match: (p) => p.startsWith('/admin/activity-logs'), title: 'Activity Logs', subtitle: 'User and system activity', icon: <Activity size={18} /> },
  { match: (p) => p.startsWith('/admin/diagnostics'), title: 'Diagnostics', subtitle: 'Application health & backend status', icon: <HeartPulse size={18} /> },
  { match: (p) => p.startsWith('/masters/banks'), title: 'Bank Master', subtitle: 'Bank accounts used on the bank register', icon: <Landmark size={ICON} /> },
  { match: (p) => p.startsWith('/masters/districts'), title: 'District Master', subtitle: 'Districts used for agency grouping', icon: <MapPin size={ICON} /> },
  { match: (p) => p.startsWith('/masters/agencies'), title: 'Agency Master', subtitle: 'Parties / agencies used across bills and reports', icon: <Briefcase size={ICON} /> },
  { match: (p) => p.startsWith('/masters/sub-categories'), title: 'Sub Category Master', subtitle: 'Detailed breakdown under each category', icon: <Layers size={ICON} /> },
  { match: (p) => p.startsWith('/masters/categories'), title: 'Category Master', subtitle: 'Income & expense categories for registers', icon: <FolderTree size={ICON} /> },
  { match: (p) => p.startsWith('/masters/partners'), title: 'Partner Master', subtitle: 'Business partners and contacts', icon: <Contact size={ICON} /> },
  { match: (p) => p.startsWith('/masters/expense-sub-categories'), title: 'Expense Sub Category Master', subtitle: 'Sub-types under expense categories', icon: <Tags size={ICON} /> },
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
      <div className="row" style={{ gap: 12, flex: 1, minWidth: 0 }}>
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
        <div style={{ minWidth: 0 }}>
          <div className="topbar__title">{meta.title}</div>
          <div className="topbar__subtitle">{meta.subtitle}</div>
        </div>
        <div className="row" style={{ gap: 10, marginLeft: 'auto', flexShrink: 0, alignItems: 'center' }}>
          <GlobalSearch />
          <NotificationBell />
        </div>
      </div>
    </header>
  )
}

const COLLAPSE_KEY = 'finerp_sidebar_collapsed'

const LABEL_HIDE_DELAY_MS = 150
const BRAND_HIDE_DELAY_MS = LABEL_HIDE_DELAY_MS

export default function Layout({ children }: { children: ReactNode }) {
  const { pageLoading } = usePageLoading()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [hideLabels, setHideLabels] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [hideBrandText, setHideBrandText] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches,
  )

  useEffect(() => { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0') }, [collapsed])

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
  const sidebarCollapsed = isMobile ? false : collapsed
  const sidebarHideLabels = isMobile ? false : hideLabels
  const sidebarHideBrandText = isMobile ? false : hideBrandText

  const shell = (
    <div className="app-shell">
      <Sidebar
        open={mobileOpen}
        collapsed={sidebarCollapsed}
        hideLabels={sidebarHideLabels}
        hideBrandText={sidebarHideBrandText}
        onNavigate={() => setMobileOpen(false)}
        onExpandForGroup={() => setCollapsed(false)}
        onClose={() => setMobileOpen(false)}
      />
      <div className="main">
        <Topbar onMenu={handleMenu} open={menuOpen} />
        <div className="content">{children}</div>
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
