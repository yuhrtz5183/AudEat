import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { fetchMyInspections, fetchMyStore, fetchMyTickets } from '../api/owner.js'
import { HomeShell } from '../home/Home.jsx'
import { NO_INSPECTIONS } from '../remediation/labels.js'
import { formatDate } from './dates.js'

function useOwnerHistory() {
  const [state, setState] = useState({ status: 'loading', store: null, inspections: [], tickets: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState({ status: 'loading', store: null, inspections: [], tickets: [] })
    Promise.all([fetchMyStore(), fetchMyInspections(), fetchMyTickets()]).then(
      ([store, inspections, tickets]) => {
        if (active) setState({ status: 'ready', store, inspections, tickets })
      },
      () => {
        if (active) setState({ status: 'error', store: null, inspections: [], tickets: [] })
      },
    )
    return () => { active = false }
  }, [attempt])

  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

export function violationsText(count) {
  if (count === 0) return 'No violations'
  return `${count} ${count === 1 ? 'violation' : 'violations'}`
}

function InspectionRow({ inspection }) {
  const flagged = inspection.violationCount > 0
  return (
    <li key={inspection.id}>
      <Link to={`/my-store/inspections/${inspection.id}`}>
        <span className={`store-inspection-icon ${flagged ? 'warning' : 'success'}`} aria-hidden="true">{flagged ? '⚠' : '✓'}</span>
        <span className="store-inspection-copy"><strong>{inspection.followUp ? 'Follow-up inspection' : 'Routine inspection'}</strong><small><time dateTime={inspection.inspectionDate}>{formatDate(inspection.inspectionDate)}</time></small></span>
        <span className={`store-inspection-result ${flagged ? 'flagged' : ''}`}>{violationsText(inspection.violationCount)}</span>
        <span className="store-inspection-arrow" aria-hidden="true">›</span>
      </Link>
    </li>
  )
}

function OwnerTicketRow({ ticket }) {
  const status = ticket.overdue ? 'Overdue' : ticket.status === 'awaiting_review' ? 'Awaiting review' : ticket.status === 'follow_up_scheduled' ? 'Follow-up scheduled' : ticket.status === 'rejected' ? 'Needs action' : 'Open'
  return (
    <li key={ticket.id}>
      <Link to={`/my-store/tickets/${ticket.id}`}>
        <span className={`store-open-ticket-status ${ticket.overdue ? 'overdue' : ticket.status === 'awaiting_review' ? 'awaiting' : ticket.status === 'follow_up_scheduled' ? 'followup' : ''}`}>{status}</span>
        <strong>{ticket.issue.requirement}</strong>
        <small>{ticket.deadline ? `${ticket.overdue ? 'Overdue' : 'Due'} ${formatDate(ticket.deadline)}` : 'No due date'}</small>
        <span className="store-inspection-arrow" aria-hidden="true">›</span>
      </Link>
    </li>
  )
}

// The owner sees history and remediation for their own store, using the same profile layout as inspectors.
export default function MyInspections() {
  const { status, store, inspections, tickets, retry } = useOwnerHistory()
  const openTickets = tickets.filter((ticket) => ticket.status !== 'approved')
  const overdueCount = openTickets.filter((ticket) => ticket.overdue).length
  const latest = inspections[0]
  const rangeStart = new Date()
  rangeStart.setMonth(rangeStart.getMonth() - 24)
  const recentCount = inspections.filter((inspection) => new Date(`${inspection.inspectionDate}T00:00:00`) >= rangeStart).length

  return (
    <HomeShell title={store?.name ?? 'Inspection history'} hideTitle ownerTicketCount={status === 'ready' ? openTickets.length : undefined} skipOwnerTicketCount>
      {status === 'loading' ? <p className="lede">Loading your inspection history…</p> : null}
      {status === 'error' ? <p className="lede">Couldn't load your store history. <button type="button" className="text-button" onClick={retry}>Try again</button></p> : null}
      {store ? <>
        <Link className="store-profile-back" to="/my-store">← Back</Link>
        <header className="store-profile-heading"><div><p>Your store</p><h1>{store.name}</h1><span>{store.address}</span></div></header>
        <section className="store-profile-summary owner-history-summary" aria-label="Store summary">
          <div className="store-summary-latest"><span className="store-summary-eyebrow">Latest inspection</span><div className="store-summary-highlight"><span className={`store-summary-icon ${latest?.violationCount ? 'warning' : 'success'}`} aria-hidden="true">{latest?.violationCount ? '⚠' : '✓'}</span><div><strong>{latest ? latest.violationCount > 0 ? 'Corrective action required' : 'No violations found' : 'No inspections yet'}</strong><small>{latest ? `Inspected ${formatDate(latest.inspectionDate)}` : 'No inspection history yet'}</small></div></div></div>
          <div className="store-summary-stat"><span className="store-summary-eyebrow">Open tickets</span><strong>{openTickets.length}</strong><small>{overdueCount} overdue</small></div>
          <div className="store-summary-stat"><span className="store-summary-eyebrow">Inspections</span><strong>{recentCount}</strong><small>Past 24 months</small></div>
        </section>
        <div className="store-profile-panels">
          <section className="store-profile-panel" aria-labelledby="owner-history-heading">
            <header><div><span>History</span><h2 id="owner-history-heading">Inspections</h2></div></header>
            {inspections.length ? <ul className="store-profile-list" aria-label="Inspections">{inspections.map((inspection) => <InspectionRow key={inspection.id} inspection={inspection} />)}</ul> : <p className="store-profile-empty">{NO_INSPECTIONS}</p>}
          </section>
          <section className="store-profile-panel" aria-labelledby="owner-remediation-heading">
            <header><div><span>Remediation</span><h2 id="owner-remediation-heading">Open tickets</h2></div></header>
            {openTickets.length ? <ul className="store-profile-tickets">{openTickets.slice(0, 5).map((ticket) => <OwnerTicketRow key={ticket.id} ticket={ticket} />)}</ul> : <p className="store-profile-empty">No open tickets for this store.</p>}
            {openTickets.length > 0 ? <Link className="store-profile-all-tickets" to="/my-store/tickets">View all tickets <span aria-hidden="true">→</span></Link> : null}
          </section>
        </div>
      </> : null}
    </HomeShell>
  )
}
