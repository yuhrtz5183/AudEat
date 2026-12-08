import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useParams } from 'react-router'
import { fetchStoreInspections, fetchTickets } from '../api/inspector.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ROLE_HOME } from '../auth/roles.js'
import { useStores } from '../auth/useStores.js'
import { formatDate } from '../owner/dates.js'
import { violationsText } from '../owner/MyInspections.jsx'

// The inspector's store pages (US 14), plus the shell every signed-in page uses.
const STORE_SELECTION_REQUIRED = 'Select a store before starting an inspection.'

const NAV_LINKS = {
  inspector: [
    { to: '/stores', label: 'Stores' },
    { to: '/tickets', label: 'Tickets' },
  ],
  owner: [
    { to: '/my-store', label: 'My store', end: true },
    { to: '/my-store/tickets', label: 'Tickets' },
    { to: '/my-store/inspections', label: 'History' },
  ],
}

export function HomeShell({ title, children }) {
  const { user, signOut } = useAuth()
  const navItems = NAV_LINKS[user.role] ?? []

  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <div className="home">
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
      <main className="home-main">
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  )
}

function useQueueCounts() {
  const [counts, setCounts] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchTickets('overdue'),
      fetchTickets('awaiting_review'),
      fetchTickets('follow_up_scheduled'),
    ]).then(
      ([overdue, awaiting, followUps]) => {
        if (active) {
          setCounts({
            overdue: overdue.length,
            awaiting: awaiting.length,
            followUps: followUps.length,
          })
        }
      },
      () => {},
    )
    return () => {
      active = false
    }
  }, [])

  return counts
}

// Inspectors land on the store list (AC 13.1). Selecting and searching stores is US 14.
export function InspectorHome() {
  const stores = useStores(true)
  const queueCounts = useQueueCounts()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const visibleStores = stores.items.filter(
    (store) =>
      store.name.toLocaleLowerCase().includes(normalizedQuery) ||
      store.address.toLocaleLowerCase().includes(normalizedQuery),
  )

  return (
    <HomeShell title="Stores">
      <p className="lede">
        Select a store to start an inspection, view history, or check its remediation tickets.
      </p>
      <div className="store-actions queue-bar">
        {queueCounts ? (
          <div className="queue-pills" aria-label="Remediation queue summary">
            <span className="queue-label">Queues:</span>
            <Link
              className={queueCounts.overdue > 0 ? 'queue-pill queue-pill-urgent' : 'queue-pill'}
              to="/tickets"
              state={{ tab: 'overdue' }}
            >
              {queueCounts.overdue} overdue
            </Link>
            <Link
              className={queueCounts.awaiting > 0 ? 'queue-pill queue-pill-pending' : 'queue-pill'}
              to="/tickets"
              state={{ tab: 'awaiting' }}
            >
              {queueCounts.awaiting} awaiting review
            </Link>
            <Link
              className="queue-pill"
              to="/tickets"
              state={{ tab: 'followUps' }}
            >
              {queueCounts.followUps} {queueCounts.followUps === 1 ? 'follow-up' : 'follow-ups'}
            </Link>
          </div>
        ) : null}
      </div>
      {location.state?.storeSelectionRequired ? (
        <p className="alert" role="alert">
          {STORE_SELECTION_REQUIRED}
        </p>
      ) : null}
      {stores.status === 'loading' ? <p className="lede">Loading stores…</p> : null}
      {stores.status === 'error' ? (
        <p className="lede">
          Couldn't load stores.{' '}
          <button type="button" className="text-button" onClick={stores.retry}>
            Try again
          </button>
        </p>
      ) : null}
      {stores.status === 'ready' && stores.items.length === 0 && normalizedQuery === '' ? (
        <p className="lede">No stores are registered yet.</p>
      ) : null}
      {stores.status === 'ready' && stores.items.length > 0 ? (
        <div className="field store-search">
          <label htmlFor="store-search">Search stores by name</label>
          <div className="search-row">
            <input
              id="store-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Enter a store name or address"
            />
            {query ? (
              <button type="button" className="text-button" onClick={() => setQuery('')}>
                Clear
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {stores.status === 'ready' && visibleStores.length === 0 && normalizedQuery !== '' ? (
        <p className="lede" role="status">No stores found</p>
      ) : null}
      {stores.status === 'ready' && visibleStores.length > 0 ? (
        <>
          <p className="store-count">
            {normalizedQuery
              ? `Showing ${visibleStores.length} of ${stores.items.length} ${stores.items.length === 1 ? 'store' : 'stores'}`
              : `${stores.items.length} ${stores.items.length === 1 ? 'store' : 'stores'}`}
          </p>
          <ul className="store-list" aria-label="Stores">
            {visibleStores.map((store) => (
              <li key={store.id}>
                <Link className="store-card" to={`/stores/${store.id}`}>
                  <span className="store-name">{store.name}</span>
                  <span className="store-address">{store.address}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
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
      fetchStoreInspections(storeId).catch(() => []),
      fetchTickets('overdue').catch(() => []),
      fetchTickets('awaiting_review').catch(() => []),
      fetchTickets('follow_up_scheduled').catch(() => []),
    ]).then(([inspections, overdue, awaiting, followUps]) => {
      if (!active) return
      const forStore = (list) => list.filter((ticket) => String(ticket.storeId) === String(storeId))
      setOverview({
        inspections,
        overdueCount: forStore(overdue).length,
        awaitingCount: forStore(awaiting).length,
        followUpCount: forStore(followUps).length,
      })
    })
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

  const latest = overview?.inspections?.[0] ?? null
  const recentInspections = overview?.inspections?.slice(0, 3) ?? []
  const activeTicketParts = overview
    ? [
        overview.overdueCount > 0 ? `${overview.overdueCount} overdue` : null,
        overview.awaitingCount > 0 ? `${overview.awaitingCount} awaiting review` : null,
        overview.followUpCount > 0
          ? `${overview.followUpCount} ${overview.followUpCount === 1 ? 'follow-up' : 'follow-ups'}`
          : null,
      ].filter(Boolean)
    : []

  return (
    <HomeShell title={store?.name ?? 'Store details'}>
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
          <div className="store-overview-card">
            <p className="store-address">{store.address}</p>
            {overview ? (
              <div className="store-stats">
                <div className="store-stat">
                  <span className="store-stat-label">Last inspection</span>
                  <strong className="store-stat-value">
                    {latest
                      ? `${formatDate(latest.inspectionDate)} · ${violationsText(latest.violationCount)}`
                      : 'No inspections yet'}
                  </strong>
                </div>
                <div className="store-stat">
                  <span className="store-stat-label">Active tickets</span>
                  {activeTicketParts.length > 0 ? (
                    <div className="store-ticket-pills">
                      {overview.overdueCount > 0 ? (
                        <Link
                          className="queue-pill queue-pill-urgent"
                          to="/tickets"
                          state={{ storeName: store.name, tab: 'overdue' }}
                        >
                          {overview.overdueCount} overdue
                        </Link>
                      ) : null}
                      {overview.awaitingCount > 0 ? (
                        <Link
                          className="queue-pill queue-pill-pending"
                          to="/tickets"
                          state={{ storeName: store.name, tab: 'awaiting' }}
                        >
                          {overview.awaitingCount} awaiting review
                        </Link>
                      ) : null}
                      {overview.followUpCount > 0 ? (
                        <Link
                          className="queue-pill"
                          to="/tickets"
                          state={{ storeName: store.name, tab: 'followUps' }}
                        >
                          {overview.followUpCount}{' '}
                          {overview.followUpCount === 1 ? 'follow-up' : 'follow-ups'}
                        </Link>
                      ) : null}
                    </div>
                  ) : (
                    <strong className="store-stat-value">No active tickets</strong>
                  )}
                </div>
              </div>
            ) : null}
            <div className="store-actions">
              <Link className="action-link" to={`/stores/${store.id}/inspections/new`}>
                Start an inspection
              </Link>
              <Link className="action-link secondary-action" to={`/stores/${store.id}/inspections`}>
                View inspection history
              </Link>
              <Link
                className="action-link secondary-action"
                to="/tickets"
                state={{ storeName: store.name }}
              >
                View remediation tickets
              </Link>
            </div>
          </div>

          {recentInspections.length > 0 ? (
            <section className="ticket-section" aria-labelledby="recent-inspections-heading">
              <h2 id="recent-inspections-heading">Recent inspections</h2>
              <ul className="ticket-list" aria-label="Recent inspections">
                {recentInspections.map((inspection) => (
                  <li key={inspection.id}>
                    <Link
                      className="store-card recent-inspection-card"
                      to={`/inspections/${inspection.id}`}
                    >
                      <span className="store-name">
                        <time dateTime={inspection.inspectionDate}>
                          {formatDate(inspection.inspectionDate)}
                        </time>
                        {' · '}
                        {violationsText(inspection.violationCount)}
                      </span>
                      {inspection.followUp ? (
                        <span className="badge history-badge">Follow-up inspection</span>
                      ) : null}
                      <span className="store-address">Inspector: {inspection.inspectorName}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
      <Link className="text-button back-link" to="/stores">Back to stores</Link>
    </HomeShell>
  )
}

export function InspectionWithoutStore() {
  return <Navigate to="/stores" replace state={{ storeSelectionRequired: true }} />
}
