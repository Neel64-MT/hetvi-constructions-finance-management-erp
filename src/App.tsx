import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Layout from './components/Layout'
import { useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import ManageBank from './pages/bank/ManageBank'
import ManageCash from './pages/cash/ManageCash'
import BillList from './pages/bills/BillList'
import BillDetail from './pages/bills/BillDetail'
import InvestorList from './pages/investors/InvestorList'
import InvestmentList from './pages/investors/InvestmentList'
import InvestmentDetail from './pages/investors/InvestmentDetail'
import LoanList from './pages/loans/LoanList'
import LoanDetail from './pages/loans/LoanDetail'
import Settings from './pages/Settings'
import UsersPage from './pages/admin/UsersPage'
import AuditTrailPage from './pages/admin/AuditTrailPage'
import ActivityLogPage from './pages/admin/ActivityLogPage'
import DiagnosticsPage from './pages/admin/DiagnosticsPage'
import MasterPage from './pages/masters/MasterPage'
import { MASTER_CONFIGS } from './pages/masters/masterConfigs'
import { EmptyState } from './components/ui'
import PageLoadingInset from './components/PageLoadingInset'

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

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/signup" element={user ? <Navigate to="/" replace /> : <Signup />} />
      <Route path="/forgot-password" element={user ? <Navigate to="/" replace /> : <ForgotPassword />} />
      <Route path="/reset-password" element={user ? <Navigate to="/" replace /> : <ResetPassword />} />

      <Route path="/" element={<Protected><Dashboard /></Protected>} />
      <Route path="/bank" element={<Protected><ManageBank /></Protected>} />
      <Route path="/cash" element={<Protected><ManageCash /></Protected>} />

      <Route path="/bills/inward" element={<Protected><BillList key="inward" direction="inward" /></Protected>} />
      <Route path="/bills/inward/:id" element={<Protected><BillDetail key="inward-detail" direction="inward" /></Protected>} />
      <Route path="/bills/outward" element={<Navigate to="/bills/inward" replace />} />
      <Route path="/bills/outward/:id" element={<Navigate to="/bills/inward" replace />} />

      <Route path="/masters/:key" element={<Protected><MasterRoute /></Protected>} />

      <Route path="/investors" element={<Protected><Navigate to="/investors/profiles" replace /></Protected>} />
      <Route path="/investors/profiles" element={<Protected><InvestorList /></Protected>} />
      <Route path="/investors/investments" element={<Protected><InvestmentList /></Protected>} />
      <Route path="/investors/investments/:id" element={<Protected><InvestmentDetail /></Protected>} />

      <Route path="/loans" element={<Protected><LoanList /></Protected>} />
      <Route path="/loans/:id" element={<Protected><LoanDetail /></Protected>} />

      <Route path="/admin/users" element={<Protected><UsersPage /></Protected>} />
      <Route path="/admin/audit-trail" element={<Protected><AuditTrailPage /></Protected>} />
      <Route path="/admin/activity-logs" element={<Protected><ActivityLogPage /></Protected>} />
      <Route path="/admin/diagnostics" element={<Protected><DiagnosticsPage /></Protected>} />

      <Route path="/settings" element={<Protected><Settings /></Protected>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
