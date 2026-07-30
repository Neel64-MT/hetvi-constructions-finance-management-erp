import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Layout from './components/Layout'
import { useAuth } from './context/AuthContext'
import { EmptyState } from './components/ui'
import PageLoadingInset from './components/PageLoadingInset'
import { MASTER_CONFIGS } from './pages/masters/masterConfigs'
import { hasPermission, type Permission } from './lib/permissions'

const Login = lazy(() => import('./pages/Login'))
const Signup = lazy(() => import('./pages/Signup'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ManageBank = lazy(() => import('./pages/bank/ManageBank'))
const BankImportHistoryPage = lazy(() => import('./pages/finance/BankImportHistoryPage'))
const CashImportHistoryPage = lazy(() => import('./pages/finance/CashImportHistoryPage'))
const ManageCash = lazy(() => import('./pages/cash/ManageCash'))
const BillList = lazy(() => import('./pages/bills/BillList'))
const BillPartyBillsApi = lazy(() => import('./pages/bills/BillPartyBillsApi'))
const BillImportHistoryPage = lazy(() => import('./pages/bills/BillImportHistoryPage'))
const BillDetail = lazy(() => import('./pages/bills/BillDetail'))
const InvestorList = lazy(() => import('./pages/investors/InvestorList'))
const InvestmentList = lazy(() => import('./pages/investors/InvestmentList'))
const InvestmentDetail = lazy(() => import('./pages/investors/InvestmentDetail'))
const LoanList = lazy(() => import('./pages/loans/LoanList'))
const LoanDetail = lazy(() => import('./pages/loans/LoanDetail'))
const Settings = lazy(() => import('./pages/Settings'))
const UsersPage = lazy(() => import('./pages/admin/UsersPage'))
const AuditTrailPage = lazy(() => import('./pages/admin/AuditTrailPage'))
const ActivityLogPage = lazy(() => import('./pages/admin/ActivityLogPage'))
const DiagnosticsPage = lazy(() => import('./pages/admin/DiagnosticsPage'))
const MasterPage = lazy(() => import('./pages/masters/MasterPage'))

function MasterRoute() {
  const { key = '' } = useParams<{ key: string }>()
  const config = MASTER_CONFIGS[key]
  if (!config) return <EmptyState title="Unknown master" desc={`No master named "${key}".`} />
  return <MasterPage key={key} config={config} />
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, bootstrapping } = useAuth()
  if (bootstrapping) {
    return <PageLoadingInset fullscreen />
  }
  if (!user) return <Navigate to="/login" replace />
  return <Layout>{children}</Layout>
}

/** Route-level permission gate (API mode). Unauthorized users redirect home. */
function RequirePermission({
  permission,
  children,
}: {
  permission: Permission
  children: React.ReactNode
}) {
  const { user } = useAuth()
  if (!hasPermission(user, permission)) {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoadingInset fullscreen />}>{children}</Suspense>
}

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={<LazyPage>{user ? <Navigate to="/" replace /> : <Login />}</LazyPage>} />
      <Route path="/signup" element={<LazyPage>{user ? <Navigate to="/" replace /> : <Signup />}</LazyPage>} />
      <Route path="/forgot-password" element={<LazyPage>{user ? <Navigate to="/" replace /> : <ForgotPassword />}</LazyPage>} />
      <Route path="/reset-password" element={<LazyPage>{user ? <Navigate to="/" replace /> : <ResetPassword />}</LazyPage>} />

      <Route path="/" element={<Protected><LazyPage><Dashboard /></LazyPage></Protected>} />
      <Route path="/bank" element={<Protected><LazyPage><ManageBank /></LazyPage></Protected>} />
      <Route
        path="/bank/imports"
        element={
          <Protected>
            <RequirePermission permission="import:execute">
              <LazyPage><BankImportHistoryPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />
      <Route
        path="/cash/imports"
        element={
          <Protected>
            <RequirePermission permission="import:execute">
              <LazyPage><CashImportHistoryPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />
      <Route path="/cash" element={<Protected><LazyPage><ManageCash /></LazyPage></Protected>} />

      <Route path="/bills/inward" element={<Protected><LazyPage><BillList key="inward" direction="inward" /></LazyPage></Protected>} />
      <Route path="/bills/inward/party/:agencyId" element={<Protected><LazyPage><BillPartyBillsApi /></LazyPage></Protected>} />
      <Route path="/bills/inward/:id" element={<Protected><LazyPage><BillDetail key="inward-detail" direction="inward" /></LazyPage></Protected>} />
      <Route
        path="/bills/imports"
        element={
          <Protected>
            <RequirePermission permission="import:execute">
              <LazyPage><BillImportHistoryPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />
      <Route path="/bills/outward" element={<Navigate to="/bills/inward" replace />} />
      <Route path="/bills/outward/:id" element={<Navigate to="/bills/inward" replace />} />

      <Route path="/masters/:key" element={<Protected><LazyPage><MasterRoute /></LazyPage></Protected>} />

      <Route path="/investors" element={<Protected><Navigate to="/investors/profiles" replace /></Protected>} />
      <Route path="/investors/profiles" element={<Protected><LazyPage><InvestorList /></LazyPage></Protected>} />
      <Route path="/investors/investments" element={<Protected><LazyPage><InvestmentList /></LazyPage></Protected>} />
      <Route path="/investors/investments/:id" element={<Protected><LazyPage><InvestmentDetail /></LazyPage></Protected>} />

      <Route path="/loans" element={<Protected><LazyPage><LoanList /></LazyPage></Protected>} />
      <Route path="/loans/:id" element={<Protected><LazyPage><LoanDetail /></LazyPage></Protected>} />

      <Route
        path="/admin/users"
        element={
          <Protected>
            <RequirePermission permission="auth:manage">
              <LazyPage><UsersPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />
      <Route
        path="/admin/audit-trail"
        element={
          <Protected>
            <RequirePermission permission="audit:read">
              <LazyPage><AuditTrailPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />
      <Route
        path="/admin/activity-logs"
        element={
          <Protected>
            <RequirePermission permission="activity:read">
              <LazyPage><ActivityLogPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />
      <Route
        path="/admin/diagnostics"
        element={
          <Protected>
            <RequirePermission permission="diagnostics:read">
              <LazyPage><DiagnosticsPage /></LazyPage>
            </RequirePermission>
          </Protected>
        }
      />

      <Route path="/settings" element={<Protected><LazyPage><Settings /></LazyPage></Protected>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
