import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Layout from './components/Layout'
import { useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Dashboard from './pages/Dashboard'
import ManageBank from './pages/bank/ManageBank'
import ManageCash from './pages/cash/ManageCash'
import BillList from './pages/bills/BillList'
import BillDetail from './pages/bills/BillDetail'
import InvestorList from './pages/investors/InvestorList'
import InvestmentList from './pages/investors/InvestmentList'
import InvestmentDetail from './pages/investors/InvestmentDetail'
import LoanList from './pages/loans/LoanList'
import Settings from './pages/Settings'
import UsersPage from './pages/admin/UsersPage'
import MasterPage from './pages/masters/MasterPage'
import { MASTER_CONFIGS } from './pages/masters/masterConfigs'
import { EmptyState } from './components/ui'
import ExtendedModuleRoute from './components/ExtendedModuleRoute'

function MasterRoute() {
  const { key = '' } = useParams<{ key: string }>()
  const config = MASTER_CONFIGS[key]
  if (!config) return <EmptyState title="Unknown master" desc={`No master named "${key}".`} />
  return <MasterPage key={key} config={config} />
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, bootstrapping } = useAuth()
  if (bootstrapping) {
    return (
      <div className="page" style={{ padding: 24 }}>
        <p className="muted">Loading session…</p>
      </div>
    )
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

      <Route path="/" element={<Protected><Dashboard /></Protected>} />
      <Route path="/bank" element={<Protected><ManageBank /></Protected>} />
      <Route path="/cash" element={<Protected><ManageCash /></Protected>} />

      <Route path="/bills/inward" element={<Protected><BillList key="inward" direction="inward" /></Protected>} />
      <Route path="/bills/inward/:id" element={<Protected><BillDetail key="inward-detail" direction="inward" /></Protected>} />
      <Route path="/bills/outward" element={<Protected><BillList key="outward" direction="outward" /></Protected>} />
      <Route path="/bills/outward/:id" element={<Protected><BillDetail key="outward-detail" direction="outward" /></Protected>} />

      <Route path="/masters/:key" element={<Protected><MasterRoute /></Protected>} />

      <Route path="/investors" element={<Protected><ExtendedModuleRoute><Navigate to="/investors/profiles" replace /></ExtendedModuleRoute></Protected>} />
      <Route path="/investors/profiles" element={<Protected><ExtendedModuleRoute><InvestorList /></ExtendedModuleRoute></Protected>} />
      <Route path="/investors/investments" element={<Protected><ExtendedModuleRoute><InvestmentList /></ExtendedModuleRoute></Protected>} />
      <Route path="/investors/investments/:id" element={<Protected><ExtendedModuleRoute><InvestmentDetail /></ExtendedModuleRoute></Protected>} />

      <Route path="/loans" element={<Protected><ExtendedModuleRoute><LoanList /></ExtendedModuleRoute></Protected>} />

      <Route path="/admin/users" element={<Protected><UsersPage /></Protected>} />

      <Route path="/settings" element={<Protected><Settings /></Protected>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
