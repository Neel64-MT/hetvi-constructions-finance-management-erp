import { Navigate } from 'react-router-dom'
import { extendedModulesEnabled } from '../config/features'

/** Block extended (non–ERP §10) routes when feature flag is off. */
export default function ExtendedModuleRoute({ children }: { children: React.ReactNode }) {
  if (!extendedModulesEnabled()) return <Navigate to="/" replace />
  return <>{children}</>
}
