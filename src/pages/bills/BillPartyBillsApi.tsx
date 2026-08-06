import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useLookups } from '../../data/hooks'
import { nameFrom, nameMap } from '../../lib/refs'
import BillListApi from './BillListApi'

export default function BillPartyBillsApi() {
  const { agencyId = '' } = useParams<{ agencyId: string }>()
  const lookups = useLookups()
  const agencyMap = useMemo(() => nameMap(lookups.agencies), [lookups.agencies])
  const partyName = nameFrom(agencyMap, agencyId)
  const title = partyName === '—' ? 'Party bills' : partyName

  return (
    <BillListApi
      direction="inward"
      fixedAgencyId={agencyId}
      partyTitle={title}
      showBackToParties
    />
  )
}
