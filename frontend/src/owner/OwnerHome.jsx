import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { fetchMyInspections, fetchMyStore } from '../api/owner.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { HomeShell } from '../home/Home.jsx'
import { NOT_AUTHORIZED } from '../remediation/labels.js'
import { formatDate } from './dates.js'

// Loads the owner's store; retry() refetches after a failure.
function useMyStore() {
  const [state, setState] = useState({ status: 'loading', store: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState({ status: 'loading', store: null })
    fetchMyStore().then(
      (store) => {
        if (active) setState({ status: 'ready', store })
      },
      () => {
        if (active) setState({ status: 'error', store: null })
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

function openTicketsText(count) {
  if (count === 0) return 'No open remediation tickets'
  return `${count} open remediation ${count === 1 ? 'ticket' : 'tickets'}`
}

// Owners land on their store (US 15). RequireRole sends them here from inspector pages.
export default function OwnerHome() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { status, store, retry } = useMyStore()
  const [latestInspection, setLatestInspection] = useState(null)

  useEffect(() => {
    let active = true
    fetchMyInspections().then(
      (inspections) => { if (active) setLatestInspection(inspections[0] ?? false) },
      () => { if (active) setLatestInspection('error') },
    )
    return () => { active = false }
  }, [])
  // Show the refusal for this visit only: Back or a reload must not repeat it (AC 15.2).
  const [notAuthorized] = useState(() => Boolean(location.state?.notAuthorized))

  useEffect(() => {
    if (location.state?.notAuthorized) {
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location, navigate])

  // The session already knows the store's name, so the heading never starts empty.
  return (
    <HomeShell title={store?.name ?? user.storeName ?? 'My store'}>
      {notAuthorized ? (
        <p className="alert" role="alert">
          {NOT_AUTHORIZED}
        </p>
      ) : null}
      {status === 'loading' ? <p className="lede">Loading your store…</p> : null}
      {status === 'error' ? (
        <p className="lede">
          Couldn't load your store.{' '}
          <button type="button" className="text-button" onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {store ? (
        <>
          <section className="owner-dashboard" aria-label="Store overview">
            <div className="owner-dashboard-heading">
              <span className="owner-dashboard-eyebrow">Store dashboard</span>
              <span className="owner-store-address">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.8"/></svg>
                {store.address}
              </span>
            </div>
            <p className="ticket-count">{openTicketsText(store.openTicketCount)}</p>
            <div className="owner-dashboard-metrics">
              <Link className={store.rejectedCount > 0 ? 'owner-metric owner-metric-alert' : 'owner-metric'} to={store.rejectedCount > 0 ? '/my-store/tickets?filter=needs-action' : '/my-store/tickets'}>
                <span className="owner-metric-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M12 3 2.8 19h18.4L12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M12 9v4m0 3h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                </span>
                <span className="owner-metric-copy"><strong>{store.rejectedCount}</strong><span>{store.rejectedCount === 1 ? 'Ticket needs further action' : 'Tickets need further action'}</span></span>
              </Link>
              <Link className="owner-metric" to="/my-store/tickets?filter=open">
                <span className="owner-metric-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" stroke="currentColor" strokeWidth="1.8"/><path d="M8 9h8M8 13h8M8 17h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
                </span>
                <span className="owner-metric-copy"><strong>{Math.max(0, store.openTicketCount - store.rejectedCount)}</strong><span>Other open {store.openTicketCount - store.rejectedCount === 1 ? 'ticket' : 'tickets'}</span></span>
              </Link>
            </div>
            <div className="store-actions">
              <Link className="action-link" to="/my-store/tickets">
                View remediation tickets
              </Link>
            </div>
            <div className="owner-recent-inspection">
              <span className="owner-calendar-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="5" width="17" height="16" rx="2" stroke="currentColor" strokeWidth="1.8"/><path d="M7.5 3v4M16.5 3v4M3.5 9h17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              </span>
              <div>
                <span className="owner-recent-label">Recent inspection</span>
                {latestInspection === 'error' ? (
                  <p>Couldn't load the recent inspection.</p>
                ) : latestInspection ? (
                  <p>{formatDate(latestInspection.inspectionDate)} · {latestInspection.followUp ? 'Follow-up' : 'Routine'} · {latestInspection.violationCount === 0 ? 'No violations' : `${latestInspection.violationCount} ${latestInspection.violationCount === 1 ? 'violation' : 'violations'}`}</p>
                ) : (
                  <p>{latestInspection === false ? 'No inspection history available.' : 'Loading recent inspection…'}</p>
                )}
              </div>
              <Link className="owner-recent-link" to="/my-store/inspections">History <span aria-hidden="true">→</span></Link>
            </div>
          </section>
        </>
      ) : null}
    </HomeShell>
  )
}
