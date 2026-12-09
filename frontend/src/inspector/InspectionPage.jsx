import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { fetchInspection } from '../api/inspector.js'
import { HomeShell } from '../home/Home.jsx'
import { formatDate } from '../owner/dates.js'
import Photo from '../components/Photo.jsx'
import { TicketDeadline, TicketStatus } from '../owner/TicketStatus.jsx'
import ChecklistEditor from './ChecklistEditor.jsx'
import CreateTicketForm from './CreateTicketForm.jsx'

function useInspection(inspectionId) {
  const [state, setState] = useState({ status: 'loading', inspection: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!/^\d+$/.test(inspectionId)) {
      setState({ status: 'notFound', inspection: null })
      return undefined
    }
    let active = true
    setState((current) =>
      current.inspection ? current : { status: 'loading', inspection: null },
    )
    fetchInspection(inspectionId).then(
      (inspection) => {
        if (active) setState({ status: 'ready', inspection })
      },
      (error) => {
        if (active) setState({ status: error.status === 404 ? 'notFound' : 'error', inspection: null })
      },
    )
    return () => {
      active = false
    }
  }, [inspectionId, attempt])

  return {
    ...state,
    retry: () => setAttempt((current) => current + 1),
    replace: (inspection) => setState({ status: 'ready', inspection }),
  }
}

function mark(result) {
  if (result.compliant === true) return 'Compliant'
  if (result.compliant === false) return 'Flagged'
  return 'Not marked'
}

// A submitted inspection's checklist. A flagged issue without a ticket can get one (US 3). A
// follow-up's issue already has one, so it links to that ticket instead (AC 7.3).
export default function InspectionPage() {
  const { inspectionId } = useParams()
  const location = useLocation()
  const { status, inspection, retry, replace } = useInspection(inspectionId)
  const [submitted, setSubmitted] = useState(false)
  const [createdId, setCreatedId] = useState(null)
  const [filter, setFilter] = useState('all')
  const justSubmitted = submitted || location.state?.submitted === true
  const results = inspection?.results ?? []
  // A follow-up's issue already has a ticket, so its flagged line never needs one (AC 7.3).
  const needsTicket = (result) =>
    result.compliant === false && !result.ticket && !inspection.followUpOfTicketId
  const compliantCount = results.filter((result) => result.compliant === true).length
  const flaggedCount = results.filter((result) => result.compliant === false).length
  const notMarkedCount = results.filter((result) => result.compliant === null).length
  const needsTicketCount = results.filter(needsTicket).length
  const urgencyRank = (result) => {
    if (needsTicket(result)) return 0
    if (result.compliant === false && result.ticket?.overdue) return 1
    if (result.compliant === false) return 2
    if (result.compliant === null) return 3
    return 4
  }
  // Creating the last missing ticket removes that filter, so show everything again.
  const activeFilter = filter === 'needsTicket' && needsTicketCount === 0 ? 'all' : filter
  const filteredResults =
    activeFilter === 'flagged'
      ? results.filter((result) => result.compliant === false)
      : activeFilter === 'needsTicket'
        ? results.filter(needsTicket)
        : results
  const visibleResults = [...filteredResults].sort((a, b) => urgencyRank(a) - urgencyRank(b))

  return (
    <HomeShell title={inspection?.storeName ?? (status === 'notFound' ? 'Inspection not found' : 'Inspection')} hideTitle={inspection?.status === 'draft'} hideSidebar={inspection?.status === 'draft'}>
      {status === 'loading' ? <p className="lede">Loading the inspection…</p> : null}
      {status === 'notFound' ? <p className="lede">Inspection not found.</p> : null}
      {status === 'error' ? (
        <p className="lede">
          Couldn't load this inspection.{' '}
          <button type="button" className="text-button" onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {inspection ? (
        <>
          {inspection.status !== 'draft' ? <p className="lede">
            <time dateTime={inspection.inspectionDate}>{formatDate(inspection.inspectionDate)}</time>
            {' · '}
            {inspection.inspectorName}
            {inspection.followUpOfTicketId ? (
              <>
                {' '}
                <span className="badge history-badge">Follow-up inspection</span>
              </>
            ) : null}
          </p> : null}
          {justSubmitted ? (
            <p className="notice" role="status">Inspection submitted.</p>
          ) : null}
          {createdId ? (
            <p className="notice" role="status">Ticket created. The store owner can see it.</p>
          ) : null}
          {inspection.status === 'draft' ? (
            <ChecklistEditor
              inspection={inspection}
              onSubmitted={(saved) => {
                replace(saved)
                setSubmitted(true)
              }}
            />
          ) : null}
          {inspection.status === 'draft' ? null : (
            <>
              <div className="inspection-summary">
                <div className="checklist-summary-pills">
                  <span className="badge badge-compliant">
                    {compliantCount} of {results.length} compliant
                  </span>
                  {notMarkedCount > 0 ? (
                    <span className="badge">{notMarkedCount} not marked</span>
                  ) : null}
                </div>
                {flaggedCount > 0 ? (
                  <div className="queue-tabs inspection-filters" role="group" aria-label="Filter checklist">
                    <button
                      type="button"
                      className={activeFilter === 'all' ? 'queue-tab active' : 'queue-tab'}
                      aria-pressed={activeFilter === 'all'}
                      onClick={() => setFilter('all')}
                    >
                      All ({results.length})
                    </button>
                    <button
                      type="button"
                      className={activeFilter === 'flagged' ? 'queue-tab active' : 'queue-tab'}
                      aria-pressed={activeFilter === 'flagged'}
                      onClick={() => setFilter('flagged')}
                    >
                      Flagged ({flaggedCount})
                    </button>
                    {needsTicketCount > 0 ? (
                      <button
                        type="button"
                        className={activeFilter === 'needsTicket' ? 'queue-tab active' : 'queue-tab'}
                        aria-pressed={activeFilter === 'needsTicket'}
                        onClick={() => setFilter('needsTicket')}
                      >
                        Needs ticket ({needsTicketCount})
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <ul className="ticket-list" aria-label="Checklist">
                {visibleResults.map((result) => {
                  const cardClass =
                    result.compliant === false
                      ? 'ticket-card checklist-card-flagged'
                      : result.compliant === true
                        ? 'ticket-card checklist-card-compliant'
                        : 'ticket-card'
                  return (
                    <li key={result.id} className={cardClass}>
                      <div className="result-header">
                        <p className="ticket-issue">{result.requirement}</p>
                  <span
                    className={`badge ${
                      result.compliant === true
                        ? 'badge-compliant'
                        : result.compliant === false
                          ? 'badge-flagged'
                          : ''
                    }`}
                  >
                    {mark(result)}
                  </span>
                </div>
                {result.comment ? (
                  <div className="inspector-comment-box">
                    <span className="comment-label">Inspector note</span>
                    <p className="comment-text">{result.comment}</p>
                  </div>
                ) : null}
                {result.photoIds && result.photoIds.length > 0 ? (
                  <ul className="photo-list" aria-label="Issue photos">
                    {result.photoIds.map((id) => (
                      <li key={id}>
                        <Photo id={id} alt="Issue photo" />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {result.ticket ? (
                  <div className="remediation-box">
                    <div className="remediation-box-header">
                      <span className="remediation-box-title">Remediation ticket</span>
                      <div className="remediation-box-actions">
                        <TicketStatus ticket={result.ticket} />
                        {result.ticket.id ? (
                          <Link className="text-button" to={`/tickets/${result.ticket.id}`}>
                            View ticket →
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <dl className="ticket-facts">
                      <div>
                        <dt>Deadline</dt>
                        <dd>
                          <TicketDeadline ticket={result.ticket} />
                        </dd>
                      </div>
                      <div>
                        <dt>Required remediation</dt>
                        <dd>{result.ticket.requiredRemediation}</dd>
                      </div>
                    </dl>
                  </div>
                ) : null}
                {result.compliant === false && inspection.followUpOfTicketId ? (
                  <p>
                    <Link className="text-button" to={`/tickets/${inspection.followUpOfTicketId}`}>
                      View the remediation ticket
                    </Link>
                  </p>
                ) : null}
                {needsTicket(result) ? (
                  <div className="ticket-action-box">
                    <div className="ticket-action-header">
                      <span className="badge overdue-badge">Action needed</span>
                      <span className="ticket-action-prompt">Create remediation ticket for this violation</span>
                    </div>
                    <CreateTicketForm
                      resultId={result.id}
                      onCreated={() => {
                        setCreatedId(result.id)
                        retry()
                      }}
                    />
                  </div>
                ) : null}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </>
      ) : null}
      {inspection?.status !== 'draft' ? <Link className="text-button back-link" to={inspection ? `/stores/${inspection.storeId}/inspections` : '/stores'}>Back to Inspection History</Link> : null}
    </HomeShell>
  )
}
