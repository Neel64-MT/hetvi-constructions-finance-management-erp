import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom'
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
const DiagnosticsPage = lazy(() => import('./pages/admin/DiagnosticsPage'))
const MasterPage = lazy(() => import('./pages/masters/MasterPage'))
const ExcelSheetsPage = lazy(() => import('./pages/excelSheets/ExcelSheetsPage'))
const ExcelSheetEditorPage = lazy(() => import('./pages/excelSheets/ExcelSheetEditorPage'))

function MasterRoute() {
  const { key = '' } = useParams<{ key: string }>()
  const config = MASTER_CONFIGS[key]
  if (!config) return <EmptyState title="Unknown master" desc={`No master named "${key}".`} />
  return <MasterPage key={key} config={config} />
}

function GuestPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoadingInset fullscreen />}>{children}</Suspense>
}

function Protected() {
  const { user, bootstrapping } = useAuth()
  if (bootstrapping) {
    return <PageLoadingInset fullscreen />
  }
  if (!user) return <Navigate to="/login" replace />
  return (
    <Layout>
      <Suspense fallback={<PageLoadingInset fullscreen />}>
        <Outlet />
      </Suspense>
    </Layout>
  )
}

/** Route-level permission gate (API mode). Unauthorized users redirect home. */
function RequirePermission({ permission }: { permission: Permission }) {
  const { user } = useAuth()
  if (!hasPermission(user, permission)) {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={<GuestPage>{user ? <Navigate to="/" replace /> : <Login />}</GuestPage>} />
      <Route path="/signup" element={<GuestPage>{user ? <Navigate to="/" replace /> : <Signup />}</GuestPage>} />
      <Route path="/forgot-password" element={<GuestPage>{user ? <Navigate to="/" replace /> : <ForgotPassword />}</GuestPage>} />
      <Route path="/reset-password" element={<GuestPage>{user ? <Navigate to="/" replace /> : <ResetPassword />}</GuestPage>} />

      <Route element={<Protected />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/bank" element={<ManageBank />} />
        <Route path="/cash" element={<ManageCash />} />
        <Route path="/bills/inward" element={<BillList direction="inward" />} />
        <Route path="/bills/inward/party/:agencyId" element={<BillPartyBillsApi />} />
        <Route path="/bills/inward/:id" element={<BillDetail direction="inward" />} />
        <Route path="/bills/outward" element={<Navigate to="/bills/inward" replace />} />
        <Route path="/bills/outward/:id" element={<Navigate to="/bills/inward" replace />} />
        <Route path="/masters/:key" element={<MasterRoute />} />
        <Route path="/investors" element={<Navigate to="/investors/profiles" replace />} />
        <Route path="/investors/profiles" element={<InvestorList />} />
        <Route path="/investors/investments" element={<InvestmentList />} />
        <Route path="/investors/investments/:id" element={<InvestmentDetail />} />
        <Route path="/loans" element={<LoanList />} />
        <Route path="/loans/:id" element={<LoanDetail />} />
        <Route path="/settings" element={<Settings />} />

        <Route element={<RequirePermission permission="import:execute" />}>
          <Route path="/bank/imports" element={<BankImportHistoryPage />} />
          <Route path="/cash/imports" element={<CashImportHistoryPage />} />
          <Route path="/bills/imports" element={<BillImportHistoryPage />} />
        </Route>
        <Route element={<RequirePermission permission="auth:manage" />}>
          <Route path="/admin/users" element={<UsersPage />} />
        </Route>
        <Route element={<RequirePermission permission="diagnostics:read" />}>
          <Route path="/admin/diagnostics" element={<DiagnosticsPage />} />
        </Route>
        <Route element={<RequirePermission permission="spreadsheets:read" />}>
          <Route path="/excel-sheets" element={<ExcelSheetsPage />} />
          <Route path="/excel-sheets/:id" element={<ExcelSheetEditorPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
