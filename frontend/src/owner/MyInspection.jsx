import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { fetchMyInspection } from '../api/owner.js'
import Photo from '../components/Photo.jsx'
import { HomeShell } from '../home/Home.jsx'
import { formatDate } from './dates.js'

export default function MyInspection() {
  const { inspectionId } = useParams()
  const [state, setState] = useState({ status: 'loading', inspection: null })
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    let active = true
    if (!/^\d+$/.test(inspectionId)) {
      setState({ status: 'notFound', inspection: null })
      return undefined
    }
    fetchMyInspection(inspectionId).then(
      (inspection) => { if (active) setState({ status: 'ready', inspection }) },
      (error) => { if (active) setState({ status: error.status === 404 ? 'notFound' : 'error', inspection: null }) },
    )
    return () => { active = false }
  }, [inspectionId])

  const inspection = state.inspection
  const results = inspection?.results ?? []
  const compliantCount = results.filter((result) => result.compliant === true).length
  const flaggedCount = results.filter((result) => result.compliant === false).length
  const visibleResults = filter === 'flagged' ? results.filter((result) => result.compliant === false) : results
  return (
    <HomeShell title={inspection?.storeName ?? 'Inspection details'} skipOwnerTicketCount={!/^\d+$/.test(inspectionId)}>
      {state.status === 'loading' ? <p className="lede">Loading inspection…</p> : null}
      {state.status === 'notFound' ? <p className="lede">Inspection not found.</p> : null}
      {state.status === 'error' ? <p className="lede">Couldn't load this inspection. Try again later.</p> : null}
      {inspection ? (
        <>
          <p className="lede">
            <time dateTime={inspection.inspectionDate}>{formatDate(inspection.inspectionDate)}</time>
            {' · '}{inspection.inspectorName}
            {inspection.followUpOfTicketId ? <span className="badge history-badge">Follow-up inspection</span> : null}
          </p>
          <div className="inspection-summary">
            <div className="checklist-summary-pills">
              <span className="badge badge-compliant">{compliantCount} of {results.length} compliant</span>
              {flaggedCount > 0 ? <span className="badge badge-flagged">{flaggedCount} flagged</span> : null}
            </div>
            {flaggedCount > 0 ? (
              <div className="queue-tabs inspection-filters" role="group" aria-label="Filter checklist">
                <button type="button" className={filter === 'all' ? 'queue-tab active' : 'queue-tab'} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
                  All ({results.length})
                </button>
                <button type="button" className={filter === 'flagged' ? 'queue-tab active' : 'queue-tab'} aria-pressed={filter === 'flagged'} onClick={() => setFilter('flagged')}>
                  Flagged ({flaggedCount})
                </button>
              </div>
            ) : null}
          </div>
          <ul className="ticket-list owner-inspection-results" aria-label="Inspection checklist">
            {visibleResults.map((result) => (
              <li className={`ticket-card ${result.compliant === true ? 'checklist-card-compliant' : 'checklist-card-flagged'}`} key={result.id}>
                <div className="result-header">
                  <h2 className="ticket-issue">{results.indexOf(result) + 1}. {result.requirement}</h2>
                  <span className={`badge ${result.compliant ? 'badge-compliant' : 'badge-flagged'}`}>
                    {result.compliant ? 'Compliant' : 'Flagged'}
                  </span>
                </div>
                {result.comment ? <div className="inspector-comment-box"><span className="comment-label">Inspector note</span><p className="comment-text">{result.comment}</p></div> : null}
                {result.photoIds?.length ? (
                  <ul className="photo-list" aria-label="Inspection photos">
                    {result.photoIds.map((id) => <li key={id}><Photo id={id} alt="Inspection evidence" /></li>)}
                  </ul>
                ) : null}
                {result.ticket ? (
                  <div className="remediation-box">
                    <div className="remediation-box-header">
                      <strong className="remediation-box-title">Remediation</strong>
                      <Link className="text-button" to={`/my-store/tickets/${result.ticket.id}`}>View ticket →</Link>
                    </div>
                    <p className="owner-inspection-remediation">{result.ticket.requiredRemediation}</p>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Link className="text-button back-link" to="/my-store/inspections">Back to inspection history</Link>
    </HomeShell>
  )
}
