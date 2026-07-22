import { isApiEnabled } from '../config/env'
import DashboardApi from './dashboard/DashboardApi'
import DashboardLocal from './dashboard/DashboardLocal'

export default function Dashboard() {
  if (isApiEnabled()) return <DashboardApi />
  return <DashboardLocal />
}
