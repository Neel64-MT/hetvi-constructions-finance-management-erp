import { useEffect, useState } from 'react'
import { Save, RotateCcw, Trash2, Database } from 'lucide-react'
import { useCollection, useSettings } from '../data/hooks'
import { saveSettings, resetToSeed, clearAll, update } from '../data/store'
import { PageHeader, Field } from '../components/ui'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/Toast'
import { formatCurrency } from '../lib/format'

export default function Settings() {
  const settings = useSettings()
  const banks = useCollection('banks')
  const { toast } = useToast()
  const [companyName, setCompanyName] = useState(settings.companyName)
  const [openingCash, setOpeningCash] = useState(String(settings.openingCashBalance))
  const [bankOpenings, setBankOpenings] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<null | 'reset' | 'clear'>(null)

  useEffect(() => {
    const next: Record<string, string> = {}
    for (const b of banks) next[b.id] = String(b.openingBalance ?? 0)
    setBankOpenings(next)
  }, [banks])

  const totalAccountOpening = banks.reduce((s, b) => {
    const raw = bankOpenings[b.id]
    return s + (Number(raw !== undefined ? raw : b.openingBalance) || 0)
  }, 0)

  const save = () => {
    saveSettings({ companyName, openingCashBalance: Number(openingCash) || 0 })
    for (const b of banks) {
      const next = Number(bankOpenings[b.id]) || 0
      if (next !== b.openingBalance) {
        update('banks', b.id, { openingBalance: next })
      }
    }
    toast('Settings saved')
  }

  return (
    <div>
      <PageHeader title="Settings" desc="System configuration and demo data controls. Auth roles are TBD (placeholder single admin)." />

      <div className="grid-2">
        <div className="card">
          <div className="card__head"><div className="card__title">General</div></div>
          <div className="card__body">
            <div className="stack" style={{ gap: 15 }}>
              <Field label="Company Name">
                <input className="input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              </Field>
              <Field label="Opening Cash Balance" hint="Initial seed balance before any cash entries. Each day's opening is this seed plus all prior days' net movements (carry-forward).">
                <input className="input" type="number" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} />
              </Field>
              <div><button className="btn btn--primary" onClick={save}><Save size={16} /> Save settings</button></div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">Opening Account Balance</div>
              <div className="card__subtitle">Seed balance per bank before register entries</div>
            </div>
          </div>
          <div className="card__body">
            {banks.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>No banks yet. Add banks under Masters → Bank.</p>
            ) : (
              <div className="stack" style={{ gap: 15 }}>
                {banks.map((b) => (
                  <Field
                    key={b.id}
                    label={b.name}
                    hint={b.accountNumber ? `A/C ••${b.accountNumber.slice(-4)}` : undefined}
                  >
                    <input
                      className="input"
                      type="number"
                      value={bankOpenings[b.id] ?? ''}
                      onChange={(e) => setBankOpenings((prev) => ({ ...prev, [b.id]: e.target.value }))}
                    />
                  </Field>
                ))}
                <div className="summary-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="muted" style={{ fontSize: 12.5 }}>Total opening (all accounts)</span>
                  <strong>{formatCurrency(totalAccountOpening)}</strong>
                </div>
                <div><button className="btn btn--primary" onClick={save}><Save size={16} /> Save account openings</button></div>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card__head"><div><div className="card__title">Demo Data</div><div className="card__subtitle">Local browser storage</div></div></div>
          <div className="card__body">
            <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
              All data is stored in your browser (localStorage). This lets you try the full system without a backend — the data layer can later be swapped for an API.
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
        message="This permanently removes every master and transaction (your login is kept). This cannot be undone."
        confirmLabel="Clear everything" danger
        onConfirm={() => { clearAll(); toast('All data cleared', 'info'); setConfirm(null) }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
