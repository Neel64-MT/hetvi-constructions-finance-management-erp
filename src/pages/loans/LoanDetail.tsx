import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { EmptyState, Badge } from '../../components/ui'
import { isApiEnabled } from '../../config/env'
import { useCollection } from '../../data/hooks'
import { formatCurrency, formatDate } from '../../lib/format'
import LoanDetailApi from './LoanDetailApi'

function LoanDetailDemo() {
  const { id } = useParams<{ id: string }>()
  const loans = useCollection('loans')
  const loan = loans.find((l) => l.id === id)

  if (!loan) {
    return (
      <div>
        <Link to="/loans" className="btn btn--sm">
          <ArrowLeft size={14} /> Back
        </Link>
        <div style={{ marginTop: 20 }}>
          <EmptyState title="Loan not found" desc="It may have been deleted." />
        </div>
      </div>
    )
  }

  return (
    <div>
      <Link to="/loans" className="btn btn--sm" style={{ marginBottom: 18 }}>
        <ArrowLeft size={14} /> Back to Loans
      </Link>
      <div className="card" style={{ padding: 20 }}>
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{loan.title}</h2>
          <Badge kind={loan.status}>{loan.status}</Badge>
        </div>
        <p className="cell-muted" style={{ marginTop: 0 }}>
          Demo mode — repayments and outstanding balances require API mode.
        </p>
        <dl className="detail-list">
          <div>
            <dt>Type</dt>
            <dd>{loan.loanType === 'taken' ? 'Loan Taken' : 'Loan Given'}</dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>{formatDate(loan.date)}</dd>
          </div>
          <div>
            <dt>Amount</dt>
            <dd>{formatCurrency(loan.amount)}</dd>
          </div>
          <div>
            <dt>Reference</dt>
            <dd>{loan.referenceNo || '—'}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

export default function LoanDetail() {
  if (isApiEnabled()) return <LoanDetailApi />
  return <LoanDetailDemo />
}
