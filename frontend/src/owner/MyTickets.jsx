import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { fetchMyTickets } from '../api/owner.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { HomeShell } from '../home/Home.jsx'
import { formatDate } from './dates.js'

function useMyTickets() {
  const [state, setState] = useState({ status: 'loading', tickets: [] })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setState({ status: 'loading', tickets: [] })
    fetchMyTickets().then(
      (tickets) => { if (active) setState({ status: 'ready', tickets }) },
      () => { if (active) setState({ status: 'error', tickets: [] }) },
    )
    return () => { active = false }
  }, [attempt])
  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

function TicketRow({ ticket }) {
  const needsAction = ticket.status === 'rejected'
  const awaiting = ticket.status === 'awaiting_review'
  const approved = ticket.status === 'approved'
  const label = ticket.overdue && !approved ? 'Overdue' : awaiting ? 'Awaiting review' : needsAction ? 'Needs action' : approved ? 'Approved' : 'Open'
  const canSubmit = ticket.status === 'open' || needsAction
  const action = canSubmit ? 'Submit evidence' : 'View'
  const destination = canSubmit ? `/my-store/tickets/${ticket.id}#evidence-form-heading` : `/my-store/tickets/${ticket.id}`
  const detail = awaiting
    ? ticket.submittedAt ? `Submitted ${formatDate(ticket.submittedAt)}` : 'Evidence submitted for review'
    : approved
      ? 'Corrective action approved'
      : ticket.requiredRemediation || ticket.issue.comment || 'Corrective action required'
  const date = approved ? 'Approved' : awaiting ? 'Awaiting review' : ticket.deadline ? `${ticket.overdue ? 'Overdue' : 'Due'} ${formatDate(ticket.deadline)}` : 'No due date'

  return (
    <li className="owner-ticket-row">
      <span className={`owner-ticket-status-chip ${ticket.overdue && !approved ? 'overdue' : awaiting ? 'awaiting' : approved ? 'approved' : needsAction ? 'action' : ''}`}><i aria-hidden="true"/>{label}</span>
      <span className="owner-ticket-row-copy"><strong>{ticket.issue.requirement}</strong><small>{detail}</small></span>
      <span className="owner-ticket-row-date">{date}</span>
      <Link to={destination} className="owner-ticket-row-action">{action}<span aria-hidden="true">→</span></Link>
    </li>
  )
}

export default function MyTickets() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedFilter = ['all', 'open', 'needs-action', 'resolved'].includes(searchParams.get('filter')) ? searchParams.get('filter') : 'all'
  const { status, tickets, retry } = useMyTickets()
  const open = tickets.filter((ticket) => ticket.status !== 'approved')
  const needsAction = open.filter((ticket) => ticket.status === 'rejected')
  const resolved = tickets.filter((ticket) => ticket.status === 'approved')
  const visible = selectedFilter === 'open' ? open : selectedFilter === 'needs-action' ? needsAction : selectedFilter === 'resolved' ? resolved : tickets

  return (
    <HomeShell title="Remediation tickets" hideTitle ownerTicketCount={status === 'ready' ? open.length : undefined} skipOwnerTicketCount>
      <header className="owner-tickets-heading"><p>{user.storeName || tickets[0]?.storeName || 'Your store'}</p><h1>Remediation tickets</h1><span>Resolve food safety issues and track evidence reviews.</span></header>
      {status === 'loading' ? <p className="lede">Loading your tickets…</p> : null}
      {status === 'error' ? <p className="lede">Couldn't load your tickets. <button type="button" className="text-button" onClick={retry}>Try again</button></p> : null}
      {status === 'ready' ? <>
        <div className="queue-tabs owner-ticket-tabs" role="tablist" aria-label="Filter remediation tickets">
          {[
            ['all', 'All', tickets.length],
            ['open', 'Open', open.length],
            ['needs-action', 'Further action', needsAction.length],
            ['resolved', 'Resolved', resolved.length],
          ].map(([value, label, count]) => <button key={value} type="button" role="tab" aria-selected={selectedFilter === value} className={selectedFilter === value ? 'queue-tab active' : 'queue-tab'} onClick={() => setSearchParams(value === 'all' ? {} : { filter: value })}>{label}<span className="owner-ticket-tab-count">{count}</span></button>)}
        </div>
        {visible.length ? <ul className="owner-ticket-rows" aria-label={`${selectedFilter === 'all' ? 'All' : selectedFilter === 'needs-action' ? 'Further action' : selectedFilter} tickets`}>{visible.map((ticket) => <TicketRow key={ticket.id} ticket={ticket}/>)}</ul> : <p className="owner-ticket-empty" role="status">{tickets.length === 0 ? 'No remediation tickets yet.' : selectedFilter === 'needs-action' ? 'No tickets need further action.' : selectedFilter === 'resolved' ? 'No resolved tickets.' : selectedFilter === 'open' ? 'No open tickets.' : 'No tickets match this filter.'}</p>}
      </> : null}
    </HomeShell>
  )
}
