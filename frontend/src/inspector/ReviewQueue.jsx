import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { fetchTickets } from '../api/inspector.js'
import { HomeShell } from '../home/Home.jsx'
import { TicketDeadline, TicketStatus } from '../owner/TicketStatus.jsx'

const LOADING = { status: 'loading', open: [], overdue: [], awaiting: [], followUps: [] }

function byDeadline(a, b) {
  return a.deadline.localeCompare(b.deadline) || a.id - b.id
}

function useQueues() {
  const [state, setState] = useState(LOADING)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState(LOADING)
    Promise.all([
      fetchTickets('open'),
      fetchTickets('rejected'),
      fetchTickets('overdue'),
      fetchTickets('awaiting_review'),
      fetchTickets('follow_up_scheduled'),
    ]).then(
      ([open, rejected, overdue, awaiting, followUps]) => {
        if (!active) return
        // Both wait for the owner. The card's status tells them apart.
        const waitingForOwner = [...open, ...rejected].toSorted(byDeadline)
        setState({ status: 'ready', open: waitingForOwner, overdue, awaiting, followUps })
      },
      () => {
        if (active) setState({ ...LOADING, status: 'error' })
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

function TicketAction({ ticket }) {
  if (ticket.followUpInspectionId) {
    return (
      <Link className="action-link ticket-card-action" to={`/inspections/${ticket.followUpInspectionId}`}>
        Complete follow-up
      </Link>
    )
  }
  if (ticket.status === 'awaiting_review') {
    return (
      <Link className="action-link ticket-card-action" to={`/tickets/${ticket.id}`}>
        Review evidence
      </Link>
    )
  }
  return null
}

function TicketCard({ ticket }) {
  return (
    <li className="ticket-card">
      <Link className="ticket-title" to={`/tickets/${ticket.id}`}>
        {ticket.issue.requirement}
      </Link>
      <p className="store-address">
        {ticket.storeId ? (
          <Link className="store-link" to={`/stores/${ticket.storeId}`}>
            {ticket.storeName}
          </Link>
        ) : (
          ticket.storeName
        )}
      </p>
      {ticket.issue.comment ? <p>{ticket.issue.comment}</p> : null}
      <dl className="ticket-facts">
        <div>
          <dt>Status</dt>
          <dd>
            <TicketStatus ticket={ticket} />
          </dd>
        </div>
        <div>
          <dt>Deadline</dt>
          <dd>
            <TicketDeadline ticket={ticket} />
          </dd>
        </div>
      </dl>
      <TicketAction ticket={ticket} />
    </li>
  )
}

function Queue({ id, title, tickets, empty, label, badgeClass = '' }) {
  return (
    <section className="queue-section" aria-labelledby={id}>
      <h2 id={id} className="queue-heading">
        <span>{title}</span>
        <span className={badgeClass ? `badge ${badgeClass}` : 'badge'}>{tickets.length}</span>
      </h2>
      {tickets.length === 0 ? (
        <p className="lede">{empty}</p>
      ) : (
        <ul className="ticket-list" aria-label={label}>
          {tickets.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </ul>
      )}
    </section>
  )
}

const TABS = ['all', 'open', 'overdue', 'awaiting', 'followUps']

// Overdue tickets (US 11), evidence waiting for review (US 6), and scheduled follow-ups (AC 7.3).
export default function ReviewQueue() {
  const location = useLocation()
  const initialTab = TABS.includes(location.state?.tab) ? location.state.tab : 'all'
  const [tab, setTab] = useState(initialTab)
  const [storeQuery, setStoreQuery] = useState(location.state?.storeName ?? '')
  const { status, open, overdue, awaiting, followUps, retry } = useQueues()
  const normalizedStore = storeQuery.trim().toLocaleLowerCase()
  const matchesStore = (ticket) =>
    normalizedStore === '' || ticket.storeName.toLocaleLowerCase().includes(normalizedStore)
  // Overdue is a derived view of open tickets; keep those cards in their own queue.
  const filteredOpen = open.filter((ticket) => !ticket.overdue && matchesStore(ticket))
  const filteredOverdue = overdue.filter(matchesStore)
  const filteredAwaiting = awaiting.filter(matchesStore)
  const filteredFollowUps = followUps.filter(matchesStore)
  // An overdue ticket can also be waiting for review or a follow-up. Count it once.
  const total = new Set(
    [...filteredOpen, ...filteredOverdue, ...filteredAwaiting, ...filteredFollowUps].map((ticket) => ticket.id),
  ).size

  return (
    <HomeShell title="Remediation tickets">
      {status === 'loading' ? <p className="lede">Loading tickets…</p> : null}
      {status === 'error' ? (
        <p className="lede">
          Couldn't load tickets.{' '}
          <button type="button" className="text-button" onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {status === 'ready' ? (
        <>
          <div className="field store-search">
            <label htmlFor="ticket-store-filter">Filter by store</label>
            <div className="search-row">
              <input
                id="ticket-store-filter"
                type="search"
                value={storeQuery}
                onChange={(event) => setStoreQuery(event.target.value)}
                placeholder="Enter a store name"
              />
              {storeQuery ? (
                <button type="button" className="text-button" onClick={() => setStoreQuery('')}>
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          <div className="queue-tabs" role="tablist" aria-label="Filter remediation tickets">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              className={tab === 'all' ? 'queue-tab active' : 'queue-tab'}
              onClick={() => setTab('all')}
            >
              All ({total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'open'}
              className={tab === 'open' ? 'queue-tab active' : 'queue-tab'}
              onClick={() => setTab('open')}
            >
              Open ({filteredOpen.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'overdue'}
              className={tab === 'overdue' ? 'queue-tab active' : 'queue-tab'}
              onClick={() => setTab('overdue')}
            >
              Overdue ({filteredOverdue.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'awaiting'}
              className={tab === 'awaiting' ? 'queue-tab active' : 'queue-tab'}
              onClick={() => setTab('awaiting')}
            >
              Awaiting review ({filteredAwaiting.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'followUps'}
              className={tab === 'followUps' ? 'queue-tab active' : 'queue-tab'}
              onClick={() => setTab('followUps')}
            >
              Follow-ups ({filteredFollowUps.length})
            </button>
          </div>

          {tab === 'all' || tab === 'open' ? (
            <Queue
              id="open-tickets"
              title="Open"
              tickets={filteredOpen}
              empty={normalizedStore ? 'No open tickets for this store.' : 'No open tickets.'}
              label="Open tickets"
            />
          ) : null}
          {tab === 'all' || tab === 'overdue' ? (
            <Queue
              id="overdue-tickets"
              title="Overdue"
              tickets={filteredOverdue}
              empty={normalizedStore ? 'No overdue tickets for this store.' : 'No tickets are overdue.'}
              label="Overdue tickets"
              badgeClass={filteredOverdue.length > 0 ? 'badge-flagged' : ''}
            />
          ) : null}
          {tab === 'all' || tab === 'awaiting' ? (
            <Queue
              id="awaiting-review"
              title="Awaiting review"
              tickets={filteredAwaiting}
              empty={
                normalizedStore
                  ? 'No tickets awaiting review for this store.'
                  : 'No tickets are waiting for review.'
              }
              label="Tickets awaiting review"
              badgeClass={filteredAwaiting.length > 0 ? 'status-pending' : ''}
            />
          ) : null}
          {tab === 'all' || tab === 'followUps' ? (
            <Queue
              id="follow-ups-scheduled"
              title="Follow-ups scheduled"
              tickets={filteredFollowUps}
              empty={
                normalizedStore
                  ? 'No follow-ups scheduled for this store.'
                  : 'No follow-ups are scheduled.'
              }
              label="Scheduled follow-ups"
            />
          ) : null}
        </>
      ) : null}
    </HomeShell>
  )
}
