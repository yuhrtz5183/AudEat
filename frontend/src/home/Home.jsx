import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useParams } from 'react-router'
import { fetchStoreDraft, fetchStoreInspections, fetchTicket, fetchTickets } from '../api/inspector.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ROLE_HOME } from '../auth/roles.js'
import { useStores } from '../auth/useStores.js'
import { formatDate } from '../owner/dates.js'
import { violationsText } from '../owner/MyInspections.jsx'
import { fetchMyStore } from '../api/owner.js'

// The inspector's store pages (US 14), plus the shell every signed-in page uses.
const STORE_SELECTION_REQUIRED = 'Select a store before starting an inspection.'

const NAV_LINKS = {
  inspector: [
    { to: '/stores', label: 'Stores' },
    { to: '/tickets', label: 'Tickets' },
  ],
  owner: [
    { to: '/my-store', label: 'Overview', icon: 'overview', end: true },
    { to: '/my-store/tickets', label: 'Tickets', icon: 'tickets' },
    { to: '/my-store/inspections', label: 'Inspection history', icon: 'inspections' },
  ],
}

function NavIcon({ name }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    stores: <><path d="M3 10h18l-1.5-6h-15L3 10Z" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></>,
    inspections: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5V3h6v1.5M8.5 12l2.2 2.2 4.8-5" /></>,
    tickets: <><path d="M5 7h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9a2 2 0 0 1 2-2Z" /><path d="M12 8v1.5m0 2v1m0 2V16" /></>,
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function useInspectorTicketCount(enabled) {
  const [count, setCount] = useState(null)

  useEffect(() => {
    if (!enabled) return undefined
    let active = true
    Promise.all([
      fetchTickets('open'),
      fetchTickets('rejected'),
      fetchTickets('overdue'),
      fetchTickets('awaiting_review'),
      fetchTickets('follow_up_scheduled'),
    ]).then(([open, rejected, overdue, awaiting, followUps]) => {
      if (!active) return
      // A ticket may appear in more than one queue; count each ticket once.
      setCount(new Set([...open, ...rejected, ...overdue, ...awaiting, ...followUps].map((ticket) => ticket.id)).size)
    }, () => {
      if (active) setCount(null)
    })
    return () => { active = false }
  }, [enabled])

  return count
}

function useOwnerTicketCount(enabled) {
  const [count, setCount] = useState(null)

  useEffect(() => {
    if (!enabled) return undefined
    let active = true
    fetchMyStore().then((store) => {
      if (active) setCount(store.openTicketCount)
    }, () => {
      if (active) setCount(null)
    })
    return () => { active = false }
  }, [enabled])

  return count
}

export function HomeShell({ title, children, hideTitle = false, hideSidebar = false, ownerTicketCount: providedOwnerTicketCount, skipOwnerTicketCount = false }) {
  const { user, signOut } = useAuth()
  const [sidebarHovered, setSidebarHovered] = useState(false)
  const navItems = NAV_LINKS[user.role] ?? []
  const isInspector = user.role === 'inspector'
  const hasWorkspaceSidebar = (isInspector || user.role === 'owner') && !hideSidebar
  const inspectorTicketCount = useInspectorTicketCount(isInspector)
  const loadedOwnerTicketCount = useOwnerTicketCount(user.role === 'owner' && !skipOwnerTicketCount && !Number.isFinite(providedOwnerTicketCount))
  const ownerTicketCount = Number.isFinite(providedOwnerTicketCount) ? providedOwnerTicketCount : loadedOwnerTicketCount

  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <div className={hideSidebar ? 'home inspection-immersive-home' : hasWorkspaceSidebar ? 'home inspector-home' : 'home'}>
      {hasWorkspaceSidebar ? (
        <aside
          className={`inspector-sidebar${sidebarHovered ? ' sidebar-expanded' : ''}`}
          aria-label={isInspector ? 'Inspector workspace' : 'Store owner workspace'}
          onMouseEnter={() => setSidebarHovered(true)}
          onMouseLeave={() => setSidebarHovered(false)}
        >
          <div className="sidebar-brand-row">
            <Link className="sidebar-brand" to={ROLE_HOME[user.role]}><span className="brand-mark" aria-hidden="true"><i/><i/><i/></span><span>AudEat</span></Link>
          </div>
          <p className="sidebar-label">Workspace</p>
          <nav className="sidebar-nav" aria-label="Workspace">
            {isInspector ? <>
              <NavLink to="/overview" className={({ isActive }) => `sidebar-link${isActive ? ' current' : ''}`}><NavIcon name="overview"/><span>Overview</span></NavLink>
              <NavLink to="/stores" className={({ isActive }) => `sidebar-link${isActive ? ' current' : ''}`}><NavIcon name="stores"/><span>Stores</span></NavLink>
              <NavLink to="/tickets" className={({ isActive }) => `sidebar-link${isActive ? ' current' : ''}`}><NavIcon name="tickets"/><span>Tickets</span>{inspectorTicketCount !== null ? <b className="sidebar-count">{inspectorTicketCount}</b> : null}</NavLink>
            </> : navItems.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `sidebar-link${isActive ? ' current' : ''}`}><NavIcon name={item.icon}/><span>{item.label}</span>{item.icon === 'tickets' && ownerTicketCount !== null ? <b className="sidebar-count">{ownerTicketCount}</b> : null}</NavLink>)}
          </nav>
          <div className="sidebar-account"><p className="sidebar-label">Signed in as</p><div className="sidebar-profile"><span className="profile-avatar" aria-hidden="true">♙</span><div className="profile-copy"><strong>{user.name}</strong><span>{isInspector ? 'Food safety inspector' : 'Store owner'}</span></div><button type="button" aria-label="Log out" title="Log out" onClick={signOut}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg><span>Log out</span></button></div></div>
        </aside>
      ) : null}
      <header className="home-bar">
        <Link className="brand brand-link" to={ROLE_HOME[user.role] ?? '/'}>
          AudEat
        </Link>
        {navItems.length > 0 ? (
          <nav className="home-nav" aria-label="Workspace">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? 'home-nav-link active' : 'home-nav-link')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        ) : null}
        <div className="account">
          <span>{user.name}</span>
          <button type="button" className="text-button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className={`home-main${hasWorkspaceSidebar ? ' inspector-main' : ''}${hideSidebar ? ' inspection-immersive-main' : ''}`}>
        {!hideTitle ? <h1>{title}</h1> : null}
        {children}
      </main>
    </div>
  )
}

// Inspectors land on the store list (AC 13.1). Selecting and searching stores is US 14.
export function InspectorHome() {
  const stores = useStores(true)
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [registry, setRegistry] = useState({ status: 'loading', inspections: {}, tickets: [] })

  useEffect(() => {
    if (stores.status === 'error') {
      setRegistry({ status: 'error', inspections: {}, tickets: [] })
      return undefined
    }
    if (stores.status !== 'ready') return undefined
    let active = true
    setRegistry({ status: 'loading', inspections: {}, tickets: [] })
    Promise.all([
      Promise.all(stores.items.map((store) => fetchStoreInspections(store.id))),
      Promise.all(['open', 'rejected', 'overdue', 'awaiting_review', 'follow_up_scheduled'].map(fetchTickets)),
    ]).then(([histories, queues]) => {
      if (!active) return
      const ticketsById = new Map()
      queues.flat().forEach((ticket) => ticketsById.set(String(ticket.id), ticket))
      setRegistry({
        status: 'ready',
        inspections: Object.fromEntries(stores.items.map((store, index) => [String(store.id), histories[index]])),
        tickets: [...ticketsById.values()],
      })
    }, () => {
      if (active) setRegistry({ status: 'error', inspections: {}, tickets: [] })
    })
    return () => { active = false }
  }, [stores.status, stores.items])

  const normalizedQuery = query.trim().toLocaleLowerCase()
  const ticketsForStore = (storeId) => registry.tickets.filter((ticket) => String(ticket.storeId) === String(storeId))
  const storeInspectionHistory = (storeId) => registry.inspections[String(storeId)] ?? []
  const storeStatus = (store) => {
    const tickets = ticketsForStore(store.id)
    if (tickets.some((ticket) => ticket.status === 'awaiting_review')) return 'awaiting'
    if (tickets.some((ticket) => ticket.overdue)) return 'overdue'
    const openCount = tickets.filter((ticket) => ['open', 'rejected', 'follow_up_scheduled'].includes(ticket.status)).length
    if (openCount > 0) return 'open'
    if (storeInspectionHistory(store.id).length === 0) return 'due'
    return 'clear'
  }
  const statusLabels = { awaiting: 'Awaiting review', overdue: 'Overdue', open: 'Open tickets', clear: 'No open issues', due: 'Inspection due' }
  const visibleStores = stores.items.filter((store) => {
    const matchesQuery = store.name.toLocaleLowerCase().includes(normalizedQuery) || store.address.toLocaleLowerCase().includes(normalizedQuery)
    return matchesQuery && (statusFilter === 'all' || storeStatus(store) === statusFilter)
  })

  return (
    <HomeShell title="Registered stores" hideTitle>
      <header className="store-registry-heading">
        <div><p className="registry-eyebrow">Registry</p><h1>Registered stores</h1><p>Find a store to review its history or begin an inspection.</p></div>
      </header>
      {location.state?.storeSelectionRequired ? (
        <p className="alert" role="alert">
          {STORE_SELECTION_REQUIRED}
        </p>
      ) : null}
      {stores.status === 'loading' || registry.status === 'loading' ? <p className="lede">Loading stores…</p> : null}
      {stores.status === 'error' ? (
        <p className="lede">
          Couldn't load stores.{' '}
          <button type="button" className="text-button" onClick={stores.retry}>
            Try again
          </button>
        </p>
      ) : null}
      {registry.status === 'error' && stores.status === 'ready' ? <p className="alert" role="alert">Store inspection and ticket summaries could not be loaded.</p> : null}
      {stores.status === 'ready' && registry.status === 'ready' ? (
        <section className="store-registry" aria-label="Registered stores">
          <div className="store-registry-tools">
            <label className="registry-search"><span aria-hidden="true">⌕</span><span className="sr-only">Search stores</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by store name or address" /></label>
            <label className="registry-status"><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="open">Open tickets</option><option value="overdue">Overdue</option><option value="awaiting">Awaiting review</option><option value="clear">No open issues</option><option value="due">Inspection due</option></select></label>
            <span className="registry-result-count">{visibleStores.length} {visibleStores.length === 1 ? 'store' : 'stores'}</span>
          </div>
          {visibleStores.length ? <ul className="registry-list" aria-label="Stores">{visibleStores.map((store) => {
            const history = storeInspectionHistory(store.id)
            const latestInspection = history[0]
            const status = storeStatus(store)
            const ticketCount = ticketsForStore(store.id).filter((ticket) => ['open', 'rejected', 'follow_up_scheduled'].includes(ticket.status)).length
            const initials = store.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()
            return <li key={store.id}><Link className="registry-row" to={`/stores/${store.id}`}><span className="registry-avatar" aria-hidden="true">{initials}</span><span className="registry-store-name"><strong>{store.name}</strong><small>{store.address}</small></span><span className="registry-inspected"><small>Last inspected</small><strong>{latestInspection ? formatDate(latestInspection.inspectionDate) : 'No recent inspection'}</strong></span><span className={`registry-status-pill ${status}`}><i/> {status === 'open' ? `${ticketCount} open ${ticketCount === 1 ? 'ticket' : 'tickets'}` : statusLabels[status]}</span><span className="registry-chevron" aria-hidden="true">›</span></Link></li>
          })}</ul> : <p className="registry-empty" role="status">{stores.items.length === 0 ? 'No stores are registered yet.' : 'No stores match your search and status filters.'}</p>}
        </section>
      ) : null}
    </HomeShell>
  )
}

export function InspectorOverview() {
  const { user } = useAuth()
  const stores = useStores(true)
  const [dashboard, setDashboard] = useState({ status: 'loading', tickets: [], inspections: [], activity: [] })
  const firstName = user.firstName || user.name?.split(' ')[0] || 'Inspector'
  const now = new Date()
  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now)
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'

  useEffect(() => {
    if (stores.status === 'error') {
      setDashboard({ status: 'error', tickets: [], inspections: [], activity: [] })
      return undefined
    }
    if (stores.status !== 'ready') return undefined
    let active = true
    setDashboard({ status: 'loading', tickets: [], inspections: [], activity: [] })
    const statuses = ['open', 'rejected', 'overdue', 'awaiting_review', 'follow_up_scheduled', 'approved']
    Promise.all([
      Promise.all(statuses.map((status) => fetchTickets(status))),
      Promise.all(stores.items.map((store) => fetchStoreInspections(store.id))),
    ]).then(async ([queues, histories]) => {
      const ticketMap = new Map()
      queues.flat().forEach((ticket) => ticketMap.set(String(ticket.id), ticket))
      const tickets = [...ticketMap.values()]
      const detailResults = await Promise.allSettled(tickets.map((ticket) => fetchTicket(ticket.id)))
      if (!active) return

      const events = []
      detailResults.forEach((result) => {
        if (result.status !== 'fulfilled') return
        const ticket = result.value
        if (ticket.createdAt) events.push({
          id: `created-${ticket.id}`,
          ticketId: ticket.id,
          title: 'Remediation ticket opened',
          storeName: ticket.storeName,
          timestamp: ticket.createdAt,
          kind: 'ticket',
        })
        ticket.submissions?.forEach((submission) => {
          events.push({
            id: `submitted-${ticket.id}-${submission.id}`,
            ticketId: ticket.id,
            title: 'New evidence submitted',
            storeName: ticket.storeName,
            timestamp: submission.submittedAt,
            kind: 'evidence',
          })
          if (submission.reviewedAt) {
            const decisions = { approved: 'Evidence approved', rejected: 'Evidence rejected', follow_up: 'Follow-up scheduled' }
            events.push({
              id: `reviewed-${ticket.id}-${submission.id}`,
              ticketId: ticket.id,
              title: decisions[submission.decision] ?? 'Evidence reviewed',
              storeName: ticket.storeName,
              timestamp: submission.reviewedAt,
              kind: submission.decision === 'approved' ? 'approved' : 'review',
            })
          }
        })
      })
      events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      setDashboard({
        status: 'ready',
        tickets,
        inspections: histories.flat(),
        activity: events,
      })
    }).catch(() => {
      if (active) setDashboard({ status: 'error', tickets: [], inspections: [], activity: [] })
    })
    return () => { active = false }
  }, [stores.status, stores.items])

  const activeStatuses = new Set(['open', 'rejected', 'awaiting_review', 'follow_up_scheduled'])
  const activeTickets = dashboard.tickets.filter((ticket) => activeStatuses.has(ticket.status))
  const overdueCount = dashboard.tickets.filter((ticket) => ticket.overdue).length
  const awaitingTickets = dashboard.tickets.filter((ticket) => ticket.status === 'awaiting_review')
  const dateKey = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  const startOfWeek = new Date(now)
  startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  const startThisWeek = dateKey(startOfWeek)
  const startLastWeekDate = new Date(startOfWeek)
  startLastWeekDate.setDate(startOfWeek.getDate() - 7)
  const startLastWeek = dateKey(startLastWeekDate)
  const thisWeekInspections = dashboard.inspections.filter((inspection) => inspection.inspectionDate >= startThisWeek && inspection.inspectionDate <= dateKey(now)).length
  const lastWeekInspections = dashboard.inspections.filter((inspection) => inspection.inspectionDate >= startLastWeek && inspection.inspectionDate < startThisWeek).length
  const weekDifference = thisWeekInspections - lastWeekInspections
  const oldestAwaiting = dashboard.activity
    .filter((event) => event.title === 'New evidence submitted' && awaitingTickets.some((ticket) => String(ticket.id) === String(event.ticketId)))
    .toSorted((a, b) => new Date(a.timestamp) - new Date(b.timestamp))[0]
  const upcomingFollowUps = dashboard.tickets
    .filter((ticket) => ticket.status === 'follow_up_scheduled' && ticket.followUpDate && ticket.followUpInspectionId)
    .toSorted((a, b) => a.followUpDate.localeCompare(b.followUpDate))
    .slice(0, 5)
  const relativeTime = (value) => {
    const elapsed = Math.max(0, Date.now() - new Date(value).getTime())
    const minutes = Math.floor(elapsed / 60000)
    if (minutes < 60) return `${minutes} min ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} hr ago`
    const days = Math.floor(hours / 24)
    return days === 1 ? 'Yesterday' : `${days} days ago`
  }

  return (
    <HomeShell title="Overview" hideTitle>
      <div className="inspector-dashboard">
        <header className="dashboard-welcome">
          <div>
            <p className="dashboard-date">{today}</p>
            <h1>{greeting}, {firstName}</h1>
            <p>Here’s what needs your attention today.</p>
          </div>
          <Link className="dashboard-primary" to="/stores">Start an inspection <span aria-hidden="true">→</span></Link>
        </header>

        {dashboard.status !== 'ready' || awaitingTickets.length > 0 ? (
          <section className="dashboard-priority" aria-labelledby="priority-heading">
            <span className="dashboard-priority-icon" aria-hidden="true">⚠</span>
            <div className="dashboard-priority-copy"><span>Priority</span><h2 id="priority-heading">{dashboard.status === 'loading' ? 'Loading review queue…' : dashboard.status === 'ready' ? `${awaitingTickets.length} evidence ${awaitingTickets.length === 1 ? 'submission is' : 'submissions are'} ready to review` : 'Review queue unavailable'}</h2><p>{oldestAwaiting ? `The oldest has been waiting for ${relativeTime(oldestAwaiting.timestamp).replace(' ago', '')}.` : dashboard.status === 'error' ? 'Review queue data is unavailable.' : 'Checking for evidence that needs your review.'}</p></div>
            <Link to="/tickets" state={{ tab: 'awaiting' }} className="dashboard-priority-link">Review evidence <span aria-hidden="true">→</span></Link>
          </section>
        ) : null}

        <section className="dashboard-metrics" aria-label="Workspace summary">
          <article className="dashboard-metric"><span className="dashboard-metric-icon mint"><NavIcon name="inspections"/></span><strong>{dashboard.status === 'ready' ? thisWeekInspections : '—'}</strong><div><b>Inspections this week</b><small>{weekDifference > 0 ? `+${weekDifference}` : weekDifference} from last week</small></div></article>
          <article className="dashboard-metric"><span className="dashboard-metric-icon rose"><NavIcon name="tickets"/></span><strong>{dashboard.status === 'ready' ? activeTickets.length : '—'}</strong><div><b>Open remediation tickets</b><small className="dashboard-danger">{overdueCount} overdue</small></div></article>
          <article className="dashboard-metric"><span className="dashboard-metric-icon mint"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><strong>{dashboard.status === 'ready' ? awaitingTickets.length : '—'}</strong><div><b>Awaiting your review</b><small>{oldestAwaiting ? `Oldest: ${relativeTime(oldestAwaiting.timestamp).replace(' ago', '')}` : 'No evidence awaiting review'}</small></div></article>
        </section>

        {dashboard.status === 'error' || stores.status === 'error' ? <p className="dashboard-error" role="alert">Some overview data couldn’t be loaded. Refresh to try again.</p> : null}

        <div className="dashboard-lower">
          <section className="dashboard-panel" aria-labelledby="scheduled-heading">
            <header><div><span>Upcoming</span><h2 id="scheduled-heading">Scheduled follow-ups</h2></div><Link to="/tickets">View tickets <span aria-hidden="true">→</span></Link></header>
            {dashboard.status === 'loading' ? <p className="dashboard-empty">Loading scheduled follow-ups…</p> : upcomingFollowUps.length === 0 ? <p className="dashboard-empty">No follow-up inspections are scheduled.</p> : (
              <ul className="dashboard-schedule">
                {upcomingFollowUps.map((ticket) => (
                  <li key={ticket.id}><time>{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${ticket.followUpDate}T12:00:00`))}</time><i/><div><b>{ticket.storeName}</b><small>{ticket.issue.requirement}</small></div><Link className="schedule-status progress" to={`/inspections/${ticket.followUpInspectionId}`}>Open follow-up</Link><span className="row-chevron">›</span></li>
                ))}
              </ul>
            )}
          </section>
          <section className="dashboard-panel dashboard-activity" aria-labelledby="activity-heading">
            <header><div><span>Activity</span><h2 id="activity-heading">Recently updated</h2></div></header>
            {dashboard.status === 'loading' ? <p className="dashboard-empty">Loading recent activity…</p> : dashboard.activity.length === 0 ? <p className="dashboard-empty">No recent ticket activity.</p> : (
              <ul>{dashboard.activity.slice(0, 3).map((event) => <li key={event.id}><Link to={`/tickets/${event.ticketId}`} className={`activity-icon ${event.kind === 'approved' ? 'green' : event.kind === 'review' ? 'red' : 'blue'}`} aria-label={`Open ticket ${event.ticketId}`}>{event.kind === 'approved' ? '✓' : event.kind === 'review' ? '!' : '▧'}</Link><div><b>{event.title}</b><small>{event.storeName} · {relativeTime(event.timestamp)}</small></div></li>)}</ul>
            )}
          </section>
        </div>
      </div>
    </HomeShell>
  )
}

export function InspectorInspections() {
  const stores = useStores(true)
  return (
    <HomeShell title="Inspections">
      <p className="lede">Choose a store to view its inspection history or start a new inspection.</p>
      {stores.status === 'loading' ? <p className="lede">Loading stores…</p> : null}
      {stores.status === 'error' ? <p className="lede">Couldn't load stores. <button type="button" className="text-button" onClick={stores.retry}>Try again</button></p> : null}
      {stores.status === 'ready' ? (
        <ul className="store-list" aria-label="Stores">
          {stores.items.map((store) => (
            <li key={store.id}>
              <div className="store-card">
                <span className="store-name">{store.name}</span>
                <span className="store-address">{store.address}</span>
                <div className="store-actions">
                  <Link className="action-link" to={`/stores/${store.id}/inspections`}>Inspection history</Link>
                  <Link className="action-link secondary-action" to={`/stores/${store.id}/inspections/new`}>Start inspection</Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </HomeShell>
  )
}

function useStoreOverview(storeId, enabled) {
  const [overview, setOverview] = useState(null)

  useEffect(() => {
    if (!enabled) return undefined
    let active = true
    Promise.all([
      fetchStoreInspections(storeId),
      fetchStoreDraft(storeId),
      fetchTickets('open'),
      fetchTickets('rejected'),
      fetchTickets('overdue'),
      fetchTickets('awaiting_review'),
      fetchTickets('follow_up_scheduled'),
    ]).then(
      ([inspections, draft, open, rejected, overdue, awaiting, followUps]) => {
        if (!active) return
        const forStore = (list) => list.filter((ticket) => String(ticket.storeId) === String(storeId))
        const allTickets = new Map(
          [...open, ...rejected, ...overdue, ...awaiting, ...followUps]
            .map((ticket) => [String(ticket.id), ticket]),
        )
        const storeTickets = [...allTickets.values()].filter((ticket) => String(ticket.storeId) === String(storeId))
        setOverview({
          inspections,
          draft,
          tickets: storeTickets,
          overdueCount: forStore(overdue).length,
          openCount: storeTickets.length,
          awaitingCount: forStore(awaiting).length,
          followUpCount: forStore(followUps).length,
        })
      },
      // Without all the lists, "No active tickets" could be false, so show no overview.
      () => {
        if (active) setOverview(null)
      },
    )
    return () => {
      active = false
    }
  }, [storeId, enabled])

  return overview
}

export function StoreDetails() {
  const { storeId } = useParams()
  const stores = useStores(true)
  const store = stores.items.find((item) => String(item.id) === storeId)
  const overview = useStoreOverview(storeId, Boolean(store))

  if (stores.status === 'ready' && !store) {
    return (
      <HomeShell title="Store not found">
        <p className="lede">This store could not be found.</p>
        <Link className="action-link" to="/stores">Back to stores</Link>
      </HomeShell>
    )
  }

  const history = overview?.inspections ?? []
  const latest = history[0] ?? null
  const recentInspections = history.slice(0, 3)
  const openTickets = overview?.tickets ?? []
  const twentyFourMonthsAgo = new Date()
  twentyFourMonthsAgo.setMonth(twentyFourMonthsAgo.getMonth() - 24)
  const inspectionsInRange = history.filter((inspection) => new Date(`${inspection.inspectionDate}T00:00:00`) >= twentyFourMonthsAgo).length
  const draftResults = overview?.draft?.results ?? []
  const completedDraftResults = draftResults.filter((result) => result.compliant !== null).length
  const draftProgress = draftResults.length ? Math.round((completedDraftResults / draftResults.length) * 100) : 0

  return (
    <HomeShell title={store?.name ?? 'Store details'} hideTitle>
      {stores.status === 'loading' ? <p className="lede">Loading store…</p> : null}
      {stores.status === 'error' ? (
        <p className="lede">
          Couldn't load the store.{' '}
          <button type="button" className="text-button" onClick={stores.retry}>
            Try again
          </button>
        </p>
      ) : null}
      {store ? (
        <>
          <Link className="store-profile-back" to="/stores">← Back</Link>
          <header className="store-profile-heading">
            <div><p>Store profile</p><h1>{store.name}</h1><span>{store.address}</span></div>
            <Link className="dashboard-primary" to={`/stores/${store.id}/inspections/new`}>{overview?.draft ? 'Resume inspection' : 'Start an inspection'} <span aria-hidden="true">→</span></Link>
          </header>

          {overview ? (
            <section className="store-profile-summary" aria-label="Store summary">
              <div className="store-summary-latest"><span className="store-summary-eyebrow">Latest inspection</span><div className="store-summary-highlight"><span className={latest?.violationCount ? 'store-summary-icon warning' : 'store-summary-icon success'} aria-hidden="true">{latest?.violationCount ? '⚠' : '✓'}</span><div><strong>{latest ? latest.violationCount > 0 ? 'Corrective action required' : 'No violations found' : 'No inspections yet'}</strong>{latest ? <small>Inspected {formatDate(latest.inspectionDate)}</small> : <small>Start an inspection to create a record.</small>}</div></div></div>
              <div className="store-summary-stat"><span className="store-summary-eyebrow">Open tickets</span><strong>{openTickets.length}</strong><small>{overview.overdueCount} overdue</small></div>
              <div className="store-summary-stat"><span className="store-summary-eyebrow">Inspections</span><strong>{inspectionsInRange}</strong><small>Past 24 months</small></div>
            </section>
          ) : <p className="lede">Loading store profile…</p>}

          {overview?.draft ? (
            <section className="store-draft-banner" aria-label="Inspection in progress">
              <div className="store-draft-progress" role="progressbar" aria-label="Inspection completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={draftProgress} style={{ '--draft-progress': `${draftProgress}%` }}><strong>{draftProgress}%</strong></div>
              <div><span>Inspection in progress</span><h2>Routine food safety inspection</h2><p>{completedDraftResults} of {draftResults.length} checkpoints completed</p></div>
              <Link to={`/stores/${store.id}/inspections/new`}>Continue <span aria-hidden="true">→</span></Link>
            </section>
          ) : null}

          <div className="store-profile-panels">
            <section className="store-profile-panel" aria-labelledby="store-history-heading">
              <header><div><span>History</span><h2 id="store-history-heading">Recent inspections</h2></div><Link to={`/stores/${store.id}/inspections`}>View all <span aria-hidden="true">→</span></Link></header>
              {recentInspections.length ? <ul className="store-profile-list" aria-label="Recent inspections">{recentInspections.map((inspection) => <li key={inspection.id}><Link to={`/inspections/${inspection.id}`}><span className={`store-inspection-icon ${inspection.violationCount > 0 ? 'warning' : 'success'}`} aria-hidden="true">{inspection.violationCount > 0 ? '⚠' : '✓'}</span><span className="store-inspection-copy"><strong>{inspection.followUp ? 'Follow-up inspection' : 'Routine inspection'}</strong><small>{formatDate(inspection.inspectionDate)}</small></span><span className={`store-inspection-result ${inspection.violationCount > 0 ? 'flagged' : ''}`}>{violationsText(inspection.violationCount)}</span><span className="store-inspection-arrow" aria-hidden="true">›</span></Link></li>)}</ul> : <p className="store-profile-empty">No inspection history yet.</p>}
            </section>
            <section className="store-profile-panel" aria-labelledby="store-tickets-heading">
              <header><div><span>Remediation</span><h2 id="store-tickets-heading">Open tickets</h2></div></header>
              {openTickets.length ? <ul className="store-profile-tickets">{openTickets.slice(0, 5).map((ticket) => <li key={ticket.id}><Link to={`/tickets/${ticket.id}`}><span className={`store-open-ticket-status ${ticket.overdue ? 'overdue' : ticket.status === 'awaiting_review' ? 'awaiting' : ticket.status === 'follow_up_scheduled' ? 'followup' : ''}`}>{ticket.overdue ? 'Overdue' : ticket.status === 'awaiting_review' ? 'Awaiting review' : ticket.status === 'follow_up_scheduled' ? 'Follow-up scheduled' : ticket.status === 'rejected' ? 'Needs action' : 'Open'}</span><strong>{ticket.issue.requirement}</strong><small>{ticket.deadline ? `${ticket.overdue ? 'Overdue' : 'Due'} ${formatDate(ticket.deadline)}` : 'No due date'}</small><span className="store-inspection-arrow" aria-hidden="true">›</span></Link></li>)}</ul> : <p className="store-profile-empty">No open tickets for this store.</p>}
              {openTickets.length > 0 ? <Link className="store-profile-all-tickets" to="/tickets" state={{ storeName: store.name }}>View all tickets <span aria-hidden="true">→</span></Link> : null}
            </section>
          </div>
        </>
      ) : null}
    </HomeShell>
  )
}

export function InspectionWithoutStore() {
  return <Navigate to="/stores" replace state={{ storeSelectionRequired: true }} />
}

