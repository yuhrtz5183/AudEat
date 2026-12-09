import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { fetchMyInspections, fetchMyStore, fetchMyTickets } from '../api/owner.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { HomeShell } from '../home/Home.jsx'
import { NOT_AUTHORIZED } from '../remediation/labels.js'
import { formatDate } from './dates.js'

function useMyStore() {
  const [state, setState] = useState({ status: 'loading', store: null })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setState({ status: 'loading', store: null })
    fetchMyStore().then(
      (store) => { if (active) setState({ status: 'ready', store }) },
      () => { if (active) setState({ status: 'error', store: null }) },
    )
    return () => { active = false }
  }, [attempt])
  return { ...state, retry: () => setAttempt((current) => current + 1) }
}

export default function OwnerHome() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { status, store, retry } = useMyStore()
  const [inspections, setInspections] = useState(null)
  const [tickets, setTickets] = useState(null)
  const [notAuthorized] = useState(() => Boolean(location.state?.notAuthorized))

  useEffect(() => {
    let active = true
    fetchMyInspections().then((items) => { if (active) setInspections(items) }, () => { if (active) setInspections([]) })
    fetchMyTickets().then((items) => { if (active) setTickets(items) }, () => { if (active) setTickets([]) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (location.state?.notAuthorized) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  const firstName = user.firstName || user.name?.trim().split(/\s+/)[0] || 'there'
  const now = new Date()
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'
  const allTickets = tickets ?? []
  const openTickets = allTickets.filter((ticket) => ticket.status !== 'approved')
  const awaitingTickets = openTickets.filter((ticket) => ticket.status === 'awaiting_review')
  const attentionTickets = [...openTickets].sort((a, b) => {
    const priority = (ticket) => ticket.overdue ? 0 : ticket.status === 'awaiting_review' ? 1 : ticket.status === 'rejected' ? 2 : 3
    return priority(a) - priority(b)
  }).slice(0, 2)
  const latest = inspections?.[0]

  return (
    <HomeShell title={store?.name ?? user.storeName ?? 'My store'} hideTitle ownerTicketCount={store?.openTicketCount} skipOwnerTicketCount>
      {notAuthorized ? <p className="alert" role="alert">{NOT_AUTHORIZED}</p> : null}
      {status === 'loading' ? <p className="lede">Loading your store…</p> : null}
      {status === 'error' ? <p className="lede">Couldn't load your store. <button type="button" className="text-button" onClick={retry}>Try again</button></p> : null}
      {store ? (
        <section className="owner-overview" aria-label="Store overview">
          <header className="owner-overview-heading"><p>{store.name}</p><h1>{greeting}, {firstName}</h1><span>{store.address}. See what needs attention and track your store’s compliance.</span></header>
          <section className="owner-overview-metrics" aria-label="Store summary">
            <Link className="owner-overview-latest" to={latest ? `/my-store/inspections/${latest.id}` : '/my-store/inspections'}><span className={`owner-overview-icon ${latest?.violationCount ? 'warning' : ''}`} aria-hidden="true">⚠</span><span><small>Latest inspection</small><strong>{latest ? latest.violationCount > 0 ? 'Corrective action required' : 'No violations found' : 'No inspection history'}</strong><em>{latest ? `${latest.violationCount} ${latest.violationCount === 1 ? 'finding' : 'findings'} · Inspected ${formatDate(latest.inspectionDate)}` : 'View inspection history'}</em></span><b>View report <i aria-hidden="true">→</i></b></Link>
            <Link className="owner-overview-metric" to="/my-store/tickets"><span className="owner-overview-icon ticket" aria-hidden="true">▧</span><span><strong>{tickets === null ? '—' : openTickets.length}</strong><small>Open tickets</small><em>{tickets === null ? 'Loading tickets' : `${store.rejectedCount} need action`}</em></span></Link>
            <Link className="owner-overview-metric" to="/my-store/tickets"><span className="owner-overview-icon clock" aria-hidden="true">◷</span><span><strong>{tickets === null ? '—' : awaitingTickets.length}</strong><small>Awaiting review</small><em>{awaitingTickets.length ? 'Evidence submitted' : 'Nothing waiting for review'}</em></span></Link>
          </section>
          <section className="owner-next-steps" aria-labelledby="owner-next-steps-heading">
            <header><div><span>Next steps</span><h2 id="owner-next-steps-heading">Tickets requiring attention</h2></div><Link to="/my-store/tickets">View all tickets <span aria-hidden="true">→</span></Link></header>
            {tickets === null ? <p className="owner-overview-empty">Loading tickets…</p> : attentionTickets.length ? <ul>{attentionTickets.map((ticket) => {
              const awaiting = ticket.status === 'awaiting_review'
              const statusLabel = ticket.overdue ? 'Overdue' : awaiting ? 'Awaiting review' : ticket.status === 'rejected' ? 'Needs action' : 'Open'
              return <li key={ticket.id} className={ticket.overdue ? 'overdue' : ''}><span className={`owner-ticket-icon ${awaiting ? 'awaiting' : ''}`} aria-hidden="true">{awaiting ? '◷' : '⚠'}</span><div className="owner-ticket-main"><span className={`store-open-ticket-status ${ticket.overdue ? 'overdue' : awaiting ? 'awaiting' : ''}`}>{statusLabel}</span><strong>{ticket.issue.requirement}</strong><small>{ticket.deadline ? `${ticket.overdue ? 'Overdue' : 'Due'} ${formatDate(ticket.deadline)} · ` : ''}Ticket #{ticket.id}</small></div><p>{awaiting ? 'Your evidence is with the inspector. No action is needed.' : ticket.requiredRemediation}</p><Link className={awaiting ? 'owner-ticket-button secondary' : 'owner-ticket-button'} to={`/my-store/tickets/${ticket.id}`}>{awaiting ? 'View submission' : 'Submit evidence'} <span aria-hidden="true">→</span></Link></li>
            })}</ul> : <p className="owner-overview-empty">No tickets need attention right now.</p>}
          </section>
        </section>
      ) : null}
    </HomeShell>
  )
}
