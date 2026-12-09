import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { fetchStoreInspections, fetchTickets } from '../api/inspector.js'
import { useStores } from '../auth/useStores.js'
import { HomeShell } from '../home/Home.jsx'
import { formatDate } from '../owner/dates.js'
import { violationsText } from '../owner/MyInspections.jsx'
import { NO_INSPECTIONS } from '../remediation/labels.js'

const QUEUE_STATUSES = ['open', 'rejected', 'overdue', 'awaiting_review', 'follow_up_scheduled']

function useHistory(storeId) {
  const [state, setState] = useState({ status: 'loading', inspections: [], tickets: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState({ status: 'loading', inspections: [], tickets: [] })
    Promise.all([
      fetchStoreInspections(storeId),
      Promise.all(QUEUE_STATUSES.map((status) => fetchTickets(status))),
    ]).then(
      ([inspections, queues]) => {
        if (!active) return
        const tickets = new Map(queues.flat().map((ticket) => [String(ticket.id), ticket]))
        setState({
          status: 'ready',
          inspections,
          tickets: [...tickets.values()].filter((ticket) => String(ticket.storeId) === String(storeId)),
        })
      },
      () => {
        if (active) setState({ status: 'error', inspections: [], tickets: [] })
      },
    )
    return () => { active = false }
  }, [storeId, attempt])

  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'followUp', label: 'Follow-up' },
  { id: 'violations', label: 'Has violations' },
  { id: 'clear', label: 'No violations' },
]

function remediationSummary(inspection, tickets) {
  if (inspection.followUp) {
    return inspection.violationCount === 0 ? 'All corrective actions verified' : 'Follow-up needs action'
  }
  const related = tickets.filter((ticket) => String(ticket.inspectionId) === String(inspection.id))
  const unresolved = related.filter((ticket) => ticket.status !== 'approved')
  if (unresolved.length) {
    return `${unresolved.length} remediation ${unresolved.length === 1 ? 'ticket' : 'tickets'} still open`
  }
  if (related.length) return 'All remediation completed'
  return inspection.violationCount > 0 ? 'No remediation ticket linked' : 'No corrective action required'
}

function InspectionRow({ inspection, tickets }) {
  const hasViolations = inspection.violationCount > 0
  return (
    <li>
      <Link className="history-table-row" to={`/inspections/${inspection.id}`}>
        <span className={`history-result-icon ${hasViolations ? 'warning' : 'success'}`} aria-hidden="true">{hasViolations ? '⚠' : '✓'}</span>
        <span className="history-inspection-cell"><strong>{inspection.followUp ? 'Follow-up inspection' : 'Routine inspection'}</strong><small>{formatDate(inspection.inspectionDate)}</small></span>
        <span className="history-inspector-cell"><small>Inspector</small><strong>{inspection.inspectorName}</strong></span>
        <span className={`history-outcome ${hasViolations ? 'flagged' : ''}`}>{violationsText(inspection.violationCount)}</span>
        <span className="history-remediation-cell">{remediationSummary(inspection, tickets)}</span>
        <span className="history-row-arrow" aria-hidden="true">›</span>
      </Link>
    </li>
  )
}

// Submitted inspections for the store the inspector selected, newest first.
export default function InspectionHistory() {
  const { storeId } = useParams()
  const stores = useStores(true)
  const store = stores.items.find((item) => String(item.id) === storeId)
  const { status, inspections, tickets, retry } = useHistory(storeId)
  const [filter, setFilter] = useState('all')
  const rangeStart = new Date()
  rangeStart.setMonth(rangeStart.getMonth() - 24)
  const inRange = inspections.filter((inspection) => new Date(`${inspection.inspectionDate}T00:00:00`) >= rangeStart)
  const activeTickets = tickets.filter((ticket) => ticket.status !== 'approved')
  const filteredInspections = inspections.filter((inspection) => {
    if (filter === 'followUp') return inspection.followUp
    if (filter === 'violations') return inspection.violationCount > 0
    if (filter === 'clear') return inspection.violationCount === 0
    return true
  })
  const filterCounts = {
    all: inspections.length,
    followUp: inspections.filter((inspection) => inspection.followUp).length,
    violations: inspections.filter((inspection) => inspection.violationCount > 0).length,
    clear: inspections.filter((inspection) => inspection.violationCount === 0).length,
  }

  return (
    <HomeShell title="Inspection history" hideTitle>
      {store ? <Link className="store-profile-back" to={`/stores/${store.id}`}>← Back</Link> : null}
      {store ? <header className="inspection-history-heading"><p>{store.name}</p><h1>Inspection history</h1><span>Review completed inspections, findings, and linked remediation work.</span></header> : null}
      {stores.status === 'ready' && !store ? <p className="lede">This store could not be found.</p> : null}
      {stores.status === 'loading' || status === 'loading' ? <p className="lede">Loading inspection history…</p> : null}
      {status === 'error' ? <p className="lede">Couldn't load inspection history. <button type="button" className="text-button" onClick={retry}>Try again</button></p> : null}
      {status === 'ready' ? (
        <>
          <section className="history-summary" aria-label="Inspection history summary">
            <div className="history-summary-total"><span className="history-summary-icon" aria-hidden="true">✓</span><strong>{inRange.length} inspections</strong><small>Past 24 months</small></div>
            <div><strong>{inRange.filter((inspection) => !inspection.followUp).length}</strong><small>Routine</small></div>
            <div><strong>{inRange.filter((inspection) => inspection.followUp).length}</strong><small>Follow-up</small></div>
            <div><strong>{activeTickets.length}</strong><small>Open remediation</small></div>
          </section>
          <div className="history-filter-tabs" role="tablist" aria-label="Filter inspection history">
            {FILTERS.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={filter === item.id ? 'history-filter-tab active' : 'history-filter-tab'} onClick={() => setFilter(item.id)}>{item.label}<span>{filterCounts[item.id]}</span></button>)}
          </div>
          {filteredInspections.length ? (
            <section className="history-table" aria-label="Inspection records">
              <div className="history-table-head"><span>Inspection</span><span>Inspector</span><span>Outcome</span><span>Remediation</span><span aria-hidden="true"/></div>
              <ul aria-label="Inspections">{filteredInspections.map((inspection) => <InspectionRow key={inspection.id} inspection={inspection} tickets={tickets} />)}</ul>
            </section>
          ) : <p className="history-empty" role="status">{inspections.length === 0 ? NO_INSPECTIONS : 'No inspections match this filter.'}</p>}
        </>
      ) : null}
    </HomeShell>
  )
}
