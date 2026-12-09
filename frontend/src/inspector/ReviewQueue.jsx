import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { fetchTicket, fetchTickets } from '../api/inspector.js'
import { HomeShell } from '../home/Home.jsx'
import { formatDate } from '../owner/dates.js'

const LOADING = { status: 'loading', open: [], overdue: [], awaiting: [], followUps: [], approved: [] }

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
      fetchTickets('approved'),
    ]).then(
      async ([open, rejected, overdue, awaiting, followUps, approved]) => {
        if (!active) return
        const awaitingDetails = await Promise.allSettled(awaiting.map((ticket) => fetchTicket(ticket.id)))
        if (!active) return
        const detailById = new Map(awaitingDetails
          .filter((result) => result.status === 'fulfilled')
          .map((result) => [String(result.value.id), result.value]))
        const detailedAwaiting = awaiting.map((ticket) => {
          const detail = detailById.get(String(ticket.id))
          const pendingSubmission = detail?.submissions?.find((submission) => submission.decision === null)
          return { ...ticket, pendingSubmission }
        })
        // Overdue and rejected tickets are still open actions; remove duplicates across queues.
        const openById = new Map([...open, ...rejected, ...overdue].map((ticket) => [String(ticket.id), ticket]))
        setState({ status: 'ready', open: [...openById.values()].toSorted(byDeadline), overdue, awaiting: detailedAwaiting, followUps, approved })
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

function TicketRow({ ticket, tab }) {
  if (tab === 'awaiting') {
    const submission = ticket.pendingSubmission
    const submittedAgo = submission?.submittedAt ? relativeSubmitted(submission.submittedAt) : 'Evidence submitted'
    const photoCount = submission?.evidencePhotoIds?.length ?? 0
    const initial = ticket.storeName?.trim()?.[0]?.toLocaleUpperCase() ?? '?'
    return (
      <li>
        <Link className="awaiting-ticket-row" to={`/tickets/${ticket.id}`}>
          <span className="awaiting-store-avatar" aria-hidden="true">{initial}</span>
          <span className="awaiting-ticket-copy"><small>{ticket.storeName}</small><strong>{ticket.issue.requirement}</strong><span>{submittedAgo}</span></span>
          <span className="awaiting-photo-count"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h3l1.5-2h7L17 7h3v12H4z"/><circle cx="12" cy="13" r="3"/></svg>{photoCount} {photoCount === 1 ? 'photo' : 'photos'}</span>
          <span className="awaiting-ticket-deadline">{ticket.deadline ? `Due ${formatDate(ticket.deadline)}` : 'No due date'}</span>
          <span className="awaiting-review-button">Review</span>
        </Link>
      </li>
    )
  }

  const destination = tab === 'followUps' && ticket.followUpInspectionId
    ? `/inspections/${ticket.followUpInspectionId}`
    : `/tickets/${ticket.id}`
  const label = ticket.overdue && tab === 'open'
    ? 'Overdue'
    : tab === 'overdue'
      ? 'Overdue'
    : tab === 'open'
      ? ticket.status === 'rejected' ? 'Needs action' : 'Open'
      : tab === 'awaiting'
        ? 'Awaiting review'
        : tab === 'followUps'
          ? 'Follow-up scheduled'
          : 'Approved'
  const timing = tab === 'open' || tab === 'overdue'
    ? ticket.deadline ? `Due ${formatDate(ticket.deadline)}` : 'No due date'
    : tab === 'followUps'
      ? ticket.followUpDate ? `Visit ${formatDate(ticket.followUpDate)}` : 'Visit scheduled'
      : tab === 'awaiting'
        ? `Inspection ${formatDate(ticket.inspectionDate)}`
        : `Inspection ${formatDate(ticket.inspectionDate)}`
  const action = tab === 'awaiting' ? 'Review' : tab === 'followUps' ? 'View visit' : tab === 'approved' ? 'View ticket' : 'Open ticket'

  return (
    <li>
      <Link className="remediation-ticket-row" to={destination}>
        <span className={`remediation-ticket-status ${ticket.overdue || tab === 'overdue' ? 'overdue' : tab}`}>{label}</span>
        <span className="remediation-ticket-copy"><strong>{ticket.issue.requirement}</strong><small>{ticket.storeName} · {ticket.issue.comment || ticket.status.replaceAll('_', ' ')}</small></span>
        <span className="remediation-ticket-date">{timing}</span>
        <span className="remediation-ticket-action">{action} <span aria-hidden="true">→</span></span>
      </Link>
    </li>
  )
}

function relativeSubmitted(value) {
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
  if (elapsedMinutes < 60) return `Submitted ${elapsedMinutes} ${elapsedMinutes === 1 ? 'min' : 'mins'} ago`
  const elapsedHours = Math.floor(elapsedMinutes / 60)
  if (elapsedHours < 24) return `Submitted ${elapsedHours} ${elapsedHours === 1 ? 'hr' : 'hrs'} ago`
  const elapsedDays = Math.floor(elapsedHours / 24)
  return elapsedDays === 1 ? 'Submitted yesterday' : `Submitted ${elapsedDays} days ago`
}

const TABS = ['open', 'overdue', 'awaiting', 'followUps', 'approved']
const TAB_COPY = {
  open: { label: 'Open tickets', heading: 'Open tickets', empty: 'No open tickets need action.' },
  overdue: { label: 'Overdue', heading: 'Overdue', empty: 'No tickets are overdue.' },
  awaiting: { label: 'Awaiting review', heading: 'Awaiting review', empty: 'No evidence is waiting for review.' },
  followUps: { label: 'Follow-up', heading: 'Follow-up', empty: 'No follow-up inspections are scheduled.' },
  approved: { label: 'Approved', heading: 'Approved', empty: 'No tickets have been approved yet.' },
}

// Overdue tickets (US 11), evidence waiting for review (US 6), and scheduled follow-ups (AC 7.3).
export default function ReviewQueue() {
  const location = useLocation()
  const requestedTab = location.state?.tab
  const initialTab = TABS.includes(requestedTab) ? requestedTab : 'open'
  const [tab, setTab] = useState(initialTab)
  const [storeQuery, setStoreQuery] = useState(location.state?.storeName ?? '')
  const { status, open, overdue, awaiting, followUps, approved, retry } = useQueues()
  const normalizedStore = storeQuery.trim().toLocaleLowerCase()
  const matchesStore = (ticket) =>
    normalizedStore === '' || ticket.storeName.toLocaleLowerCase().includes(normalizedStore)
  // Overdue is a derived view of open tickets; keep those cards in their own queue.
  const filteredOpen = open.filter(matchesStore)
  const filteredOverdue = overdue.filter(matchesStore)
  const filteredAwaiting = awaiting.filter(matchesStore)
  const filteredFollowUps = followUps.filter(matchesStore)
  const filteredApproved = approved.filter(matchesStore)
  const tabTickets = { open: filteredOpen, overdue: filteredOverdue, awaiting: filteredAwaiting, followUps: filteredFollowUps, approved: filteredApproved }[tab]

  return (
    <HomeShell title="Tickets" hideTitle>
      <header className="tickets-page-heading"><p>Remediation</p><h1>Tickets</h1><span>Track open corrective actions and review evidence submitted by store owners.</span></header>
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
            {TABS.map((key) => {
              const tickets = { open: filteredOpen, overdue: filteredOverdue, awaiting: filteredAwaiting, followUps: filteredFollowUps, approved: filteredApproved }[key]
              return <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'queue-tab active' : 'queue-tab'} onClick={() => setTab(key)}>{TAB_COPY[key].label}{['open', 'overdue', 'awaiting'].includes(key) ? <span className="queue-tab-count">{tickets.length}</span> : null}</button>
            })}
          </div>
          <ul className={`remediation-ticket-list${tab === 'awaiting' ? ' awaiting-ticket-list' : ''}`} aria-label={TAB_COPY[tab].label}>
            {tabTickets.map((ticket) => <TicketRow key={ticket.id} ticket={ticket} tab={tab} />)}
          </ul>
          {tabTickets.length === 0 ? <p className="remediation-empty">{normalizedStore ? `No ${TAB_COPY[tab].heading.toLocaleLowerCase()} tickets for this store.` : TAB_COPY[tab].empty}</p> : null}
        </>
      ) : null}
    </HomeShell>
  )
}
