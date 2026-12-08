import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { fetchMyTickets } from '../api/owner.js'
import { HomeShell } from '../home/Home.jsx'
import { formatDate } from './dates.js'
import { TicketDeadline, TicketStatus } from './TicketStatus.jsx'

// Loads the store's tickets; retry() refetches after a failure.
function useMyTickets() {
  const [state, setState] = useState({ status: 'loading', tickets: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState({ status: 'loading', tickets: [] })
    fetchMyTickets().then(
      (tickets) => {
        if (active) setState({ status: 'ready', tickets })
      },
      () => {
        if (active) setState({ status: 'error', tickets: [] })
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

function TicketCard({ ticket }) {
  const needsAction = ticket.status === 'rejected'
  // The API counts days past an approved ticket's deadline too, but nothing is due then.
  const urgentDeadline = ticket.status !== 'approved' && (ticket.overdue || ticket.daysRemaining <= 3)
  return (
    <li className={`ticket-card owner-ticket-card${ticket.status === 'approved' ? ' owner-ticket-resolved' : ''}${needsAction ? ' owner-ticket-needs-action' : ''}`}>
      <div className="owner-ticket-heading">
        {needsAction ? (
          <Link className="ticket-title" to={`/my-store/tickets/${ticket.id}`}>
            {ticket.issue.requirement}
          </Link>
        ) : (
          <Link className="ticket-title" to={`/my-store/tickets/${ticket.id}`}>
            {ticket.issue.requirement}
          </Link>
        )}
        <TicketStatus ticket={ticket} />
      </div>
      <dl className="ticket-facts">
          <div>
            <dt>Deadline</dt>
            <dd>
              <span className={urgentDeadline ? 'owner-deadline-urgent' : ''}><TicketDeadline ticket={ticket} /></span>
            </dd>
          </div>
          {ticket.issue.comment ? (
            <div>
              <dt>Inspector's comment</dt>
              <dd>{ticket.issue.comment}</dd>
            </div>
          ) : null}
          <div>
            <dt>Required fix</dt>
            <dd>{ticket.requiredRemediation}</dd>
          </div>
          {ticket.followUpDate ? (
            <div>
              <dt>Follow-up inspection</dt>
              <dd><time dateTime={ticket.followUpDate}>{formatDate(ticket.followUpDate)}</time></dd>
            </div>
          ) : null}
      </dl>
      {needsAction ? (
        <Link className="owner-ticket-action owner-ticket-action-urgent" to={`/my-store/tickets/${ticket.id}#evidence-form-heading`}>
          Resubmit evidence <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </li>
  )
}

// The store's tickets in the API's order: open ones by nearest deadline, so overdue ones
// come first, then approved ones (AC 4.1, 10.1, 10.2).
export default function MyTickets() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedFilter = ['all', 'open', 'needs-action', 'resolved'].includes(searchParams.get('filter'))
    ? searchParams.get('filter')
    : 'all'
  const { status, tickets, retry } = useMyTickets()
  const open = tickets.filter((ticket) => ticket.status !== 'approved')
  const needsAction = open.filter((ticket) => ticket.status === 'rejected')
  const resolved = tickets.filter((ticket) => ticket.status === 'approved')
  const visibleOpen = selectedFilter === 'needs-action' ? needsAction : open
  const showOpen = selectedFilter === 'all' || selectedFilter === 'open' || selectedFilter === 'needs-action'
  const showResolved = selectedFilter === 'all' || selectedFilter === 'resolved'

  return (
    <HomeShell title="Remediation tickets">
      {status === 'loading' ? <p className="lede">Loading your tickets…</p> : null}
      {status === 'error' ? (
        <p className="lede">
          Couldn't load your tickets.{' '}
          <button type="button" className="text-button" onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {status === 'ready' && tickets.length === 0 ? (
        <p className="lede">No remediation tickets</p>
      ) : null}
      {status === 'ready' && tickets.length > 0 ? (
        <>
          <div className="queue-tabs owner-ticket-tabs" role="tablist" aria-label="Filter remediation tickets">
            {[
              ['all', 'All', tickets.length],
              ['open', 'Open', open.length],
              ['needs-action', 'Further action', needsAction.length],
              ['resolved', 'Resolved', resolved.length],
            ].map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={selectedFilter === value}
                className={selectedFilter === value ? 'queue-tab active' : 'queue-tab'}
                onClick={() => setSearchParams(value === 'all' ? {} : { filter: value })}
              >
                {label} ({count})
              </button>
            ))}
          </div>
          {showOpen && visibleOpen.length > 0 ? (
            <ul className="ticket-list" aria-label="Open tickets">
              {visibleOpen.map((ticket) => (
                <TicketCard key={ticket.id} ticket={ticket} />
              ))}
            </ul>
          ) : showOpen ? (
            <p className="ticket-count">{selectedFilter === 'needs-action' ? 'No tickets were sent back for further action.' : 'No open remediation tickets.'}</p>
          ) : null}
          {showResolved && resolved.length > 0 ? (
            <section className="resolved-tickets" aria-labelledby="resolved-heading">
              <h2 id="resolved-heading">Resolved</h2>
              <ul className="ticket-list" aria-label="Resolved tickets">
                {resolved.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} />
                ))}
              </ul>
            </section>
          ) : null}
          {selectedFilter === 'resolved' && resolved.length === 0 ? (
            <p className="ticket-count">No resolved tickets.</p>
          ) : null}
        </>
      ) : null}
      <Link className="text-button back-link" to="/my-store">Back to my store</Link>
    </HomeShell>
  )
}
