import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { fetchMyInspections } from '../api/owner.js'
import { HomeShell } from '../home/Home.jsx'
import { NO_INSPECTIONS } from '../remediation/labels.js'
import { formatDate } from './dates.js'

// Loads the store's history; retry() refetches after a failure.
function useMyInspections() {
  const [state, setState] = useState({ status: 'loading', inspections: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState({ status: 'loading', inspections: [] })
    fetchMyInspections().then(
      (inspections) => {
        if (active) setState({ status: 'ready', inspections })
      },
      () => {
        if (active) setState({ status: 'error', inspections: [] })
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

export function violationsText(count) {
  if (count === 0) return 'No violations'
  return `${count} ${count === 1 ? 'violation' : 'violations'}`
}

function InspectionRow({ inspection }) {
  const outcome = inspection.followUp
    ? inspection.violationCount === 0
      ? 'Issue fixed'
      : 'Issue still flagged'
    : inspection.violationCount === 0
      ? 'Passed'
      : 'Needs attention'
  return (
    <li className="ticket-card owner-history-card">
      <Link className="owner-history-link" to={`/my-store/inspections/${inspection.id}`} aria-label={`View inspection from ${formatDate(inspection.inspectionDate)}`}>
      <div className="history-card-top">
        <strong className="store-name">
          <time dateTime={inspection.inspectionDate}>{formatDate(inspection.inspectionDate)}</time>
        </strong>
        <span
          className={
            inspection.violationCount === 0 ? 'badge badge-compliant' : 'badge badge-flagged'
          }
        >
          {outcome}
        </span>
        {inspection.followUp ? (
          <span className="history-kind">Follow-up</span>
        ) : null}
      </div>
      <span className="owner-history-meta">
        Inspected by {inspection.inspectorName}<span aria-hidden="true"> · </span>{violationsText(inspection.violationCount)}
      </span>
      <span className="owner-history-arrow" aria-hidden="true">→</span>
      </Link>
    </li>
  )
}

// The store's completed inspections in the API's order, newest first (AC 9.1). There is no
// store to choose: the API always answers for the owner's own store (AC 9.2).
export default function MyInspections() {
  const { status, inspections, retry } = useMyInspections()

  return (
    <HomeShell title="Inspection History">
      {status === 'loading' ? <p className="lede">Loading your inspection history…</p> : null}
      {status === 'error' ? (
        <p className="lede">
          Couldn't load your inspection history.{' '}
          <button type="button" className="text-button" onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {status === 'ready' && inspections.length === 0 ? (
        <p className="lede">{NO_INSPECTIONS}</p>
      ) : null}
      {status === 'ready' && inspections.length > 0 ? (
        <>
          <p className="store-count">
            {inspections.length} {inspections.length === 1 ? 'inspection' : 'inspections'}
          </p>
          <ul className="ticket-list" aria-label="Inspections">
            {inspections.map((inspection) => (
              <InspectionRow key={inspection.id} inspection={inspection} />
            ))}
          </ul>
        </>
      ) : null}
      <Link className="text-button back-link" to="/my-store">Back to my store</Link>
    </HomeShell>
  )
}
