import { useEffect, useState } from 'react'
import { Save, RotateCcw, Trash2, Database } from 'lucide-react'
import { useSettings } from '../data/hooks'
import { saveSettings, resetToSeed, clearAll } from '../data/store'
import { PageHeader, Field } from '../components/ui'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/Toast'
import { blockNegativeNumberKeys, parseNonNegativeInput } from '../lib/numbers'
import { isApiEnabled } from '../config/env'
import * as settingsApi from '../api/resources/settings'
import { ApiError } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { hasPermission, canWriteFinance } from '../lib/permissions'
import { fieldErrorsFromApi, messageFromApi } from '../lib/apiErrors'
import * as openingBalancesApi from '../api/resources/openingBalances'
import { useSyncPageLoading } from '../context/PageLoadingContext'

export default function Settings() {
  const settings = useSettings()
  const { toast } = useToast()
  const { user, logout, updateProfile } = useAuth()
  const apiMode = isApiEnabled()
  const canWrite = hasPermission(user, 'settings:write')
  const canWriteCashOpening = canWriteFinance(user) || canWrite

  const [companyName, setCompanyName] = useState(settings.companyName)
  const [openingCash, setOpeningCash] = useState(String(settings.openingCashBalance))
  const [email, setEmail] = useState(user?.email ?? '')
  const [confirm, setConfirm] = useState<null | 'reset' | 'clear'>(null)
  const [loading, setLoading] = useState(apiMode)
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  useSyncPageLoading(apiMode && loading)

  useEffect(() => {
    if (user?.email) setEmail(user.email)
  }, [user?.email])

  useEffect(() => {
    if (!apiMode) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const data = await settingsApi.getSettings()
        const ob = await openingBalancesApi.getOpeningBalances().catch(() => null)
        if (cancelled) return
        setCompanyName(data.company?.companyName ?? '')
        setOpeningCash(String(ob?.openingCashBalance ?? data.company?.openingCashBalance ?? 0))
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await logout()
          return
        }
        toast(messageFromApi(e, 'Failed to load settings'), 'error')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [apiMode, logout, toast])

  const save = async () => {
    if (apiMode) {
      setSaving(true)
      setFieldErrors({})
      try {
        const trimmedEmail = email.trim()
        if (!trimmedEmail) {
          setFieldErrors({ email: 'Email is required' })
          toast('Email is required', 'error')
          return
        }
        if (user && trimmedEmail.toLowerCase() !== user.email.toLowerCase()) {
          const profile = await updateProfile({ email: trimmedEmail })
          if (!profile.ok) {
            setFieldErrors(profile.fieldErrors ?? { email: profile.error || 'Email update failed' })
            toast(profile.error || 'This email is already taken', 'error')
            return
          }
        }
        if (canWrite) {
          await settingsApi.patchSettings({ company: { companyName } })
        }
        if (canWriteCashOpening) {
          await openingBalancesApi.patchCashOpeningBalance(Number(openingCash) || 0)
        }
        saveSettings({ companyName, openingCashBalance: Number(openingCash) || 0 })
        toast('Settings saved')
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await logout()
          return
        }
        if (e instanceof ApiError && e.status === 403) {
          toast('You do not have permission to save settings', 'error')
          return
        }
        if (e instanceof ApiError && e.status === 409) {
          const fields = fieldErrorsFromApi(e)
          if (fields.email) {
            setFieldErrors(fields)
            toast(fields.email, 'error')
            return
          }
          toast(messageFromApi(e, 'Opening cash balance cannot be changed after transactions exist'), 'error')
          return
        }
        setFieldErrors(fieldErrorsFromApi(e))
        toast(messageFromApi(e), 'error')
      } finally {
        setSaving(false)
      }
      return
    }

    setFieldErrors({})
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setFieldErrors({ email: 'Email is required' })
      toast('Email is required', 'error')
      return
    }
    if (user && trimmedEmail.toLowerCase() !== user.email.toLowerCase()) {
      const profile = await updateProfile({ email: trimmedEmail })
      if (!profile.ok) {
        setFieldErrors(profile.fieldErrors ?? { email: profile.error || 'Email update failed' })
        toast(profile.error || 'This email is already taken', 'error')
        return
      }
    }
    saveSettings({ companyName, openingCashBalance: Number(openingCash) || 0 })
    toast('Settings saved')
  }

  return (
    <div>
      <PageHeader title="Settings" desc="System configuration and demo data controls." />

      <div className="grid-2">
        <div className="card">
          <div className="card__head"><div className="card__title">General</div></div>
          <div className="card__body">
              <div className="stack" style={{ gap: 15 }}>
                <Field label="Company Name" error={fieldErrors.companyName}>
                  <input className="input" value={companyName} disabled={apiMode && !canWrite} onChange={(e) => setCompanyName(e.target.value)} />
                </Field>
                <Field label="Email" error={fieldErrors.email} hint="Your login email. Must be unique across users.">
                  <input
                    className="input"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (fieldErrors.email) setFieldErrors((f) => ({ ...f, email: '' }))
                    }}
                  />
                </Field>
                <Field label="Opening Cash Balance" hint="Initial seed balance before any cash entries. Each day's opening is this seed plus all prior days' net movements (carry-forward)." error={fieldErrors.openingCashBalance}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="any"
                    disabled={apiMode && !canWriteCashOpening}
                    value={openingCash}
                    onKeyDown={blockNegativeNumberKeys}
                    onChange={(e) => {
                      const raw = e.target.value
                      if (raw === '' || raw === '.') { setOpeningCash(raw); return }
                      const n = parseNonNegativeInput(raw)
                      if (n == null) return
                      setOpeningCash(raw)
                    }}
                  />
                </Field>
                <div>
                  <button className="btn btn--primary" onClick={() => void save()} disabled={saving}>
                    <Save size={16} /> {saving ? 'Saving…' : 'Save settings'}
                  </button>
                </div>
              </div>
          </div>
        </div>

        {!apiMode && (
          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">Demo Data</div>
                <div className="card__subtitle">Local browser storage</div>
              </div>
            </div>
            <div className="card__body">
              <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
                All data is stored in your browser (localStorage). This lets you try the full system without a backend.
              </p>
              <div className="row" style={{ gap: 10, marginTop: 8 }}>
                <button className="btn" onClick={() => setConfirm('reset')}><RotateCcw size={15} /> Reset to sample data</button>
                <button className="btn btn--danger" onClick={() => setConfirm('clear')}><Trash2 size={15} /> Clear all data</button>
              </div>
              <div className="summary-box" style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
                <Database size={18} className="faint" />
                <span className="muted" style={{ fontSize: 12.5 }}>Storage key: <code>finerp_db_v1</code></span>
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirm === 'reset'}
        title="Reset to sample data?"
        message="This replaces all current data with the original demo dataset (banks, sites, vendors, sample entries & bills)."
        confirmLabel="Reset"
        onConfirm={() => { resetToSeed(); toast('Data reset to sample', 'info'); setConfirm(null) }}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'clear'}
        title="Clear all data?"
        message="This removes all transactions, bills, and master records from local storage."
        confirmLabel="Clear"
        danger
        onConfirm={() => { clearAll(); toast('All data cleared', 'info'); setConfirm(null) }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
