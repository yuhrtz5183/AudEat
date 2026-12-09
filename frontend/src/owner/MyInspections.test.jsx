import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, requestsTo, signInAs, stubApi } from '../test/renderApp.jsx'
import { violationsText } from './MyInspections.jsx'

const TODAY = '2026-11-04'

function stubHistory(response) {
  return stubApi({ today: TODAY, override: (method, path) => path === '/api/my-store/inspections' ? response() : null })
}

function summary(fields = {}) {
  return { id: 1, inspectionDate: '2026-10-01', inspectorName: 'Ivy Inspector', violationCount: 0, followUp: false, ...fields }
}

function historyPanel() { return screen.getByRole('heading', { name: 'Inspections' }).closest('section') }

async function openHistory(who = 'owner') {
  signInAs(who)
  renderApp('/my-store/inspections')
  await screen.findByRole('heading', { name: 'Inspections' })
}

describe("a store owner sees their own inspection history (US 9)", () => {
  it('shows store information, inspection records and live summary totals', async () => {
    const { fetch } = stubApi({ today: TODAY })
    await openHistory()
    expect(screen.getByText('Blue Plate Diner')).toBeInTheDocument()
    const history = historyPanel()
    expect(within(history).getAllByRole('listitem')).toHaveLength(3)
    expect(within(history).getByText('Oct 25, 2026')).toBeInTheDocument()
    expect(within(history).getByText('6 violations')).toBeInTheDocument()
    expect(screen.getByText('Latest inspection')).toBeInTheDocument()
    expect(screen.getAllByText('Open tickets')).toHaveLength(2)
    expect(requestsTo(fetch, '/api/my-store/inspections')).toHaveLength(1)
  })

  it('keeps each owner scoped to their own store and its inspections', async () => {
    stubApi({ today: TODAY })
    await openHistory('otherOwner')
    expect(screen.getByText('Corner Bakery Co.')).toBeInTheDocument()
    expect(screen.getByText('Oct 30, 2026')).toBeInTheDocument()
    expect(screen.queryByText('Oct 25, 2026')).not.toBeInTheDocument()
  })

  it('preserves the API inspection order and marks follow-ups', async () => {
    stubHistory(() => Response.json([
      summary({ id: 2, inspectionDate: '2026-09-01', violationCount: 2, followUp: true }),
      summary({ id: 1, inspectionDate: '2026-10-01', violationCount: 1 }),
    ]))
    await openHistory()
    const rows = within(historyPanel()).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Sep 1, 2026')
    expect(rows[0]).toHaveTextContent('Follow-up inspection')
    expect(rows[1]).toHaveTextContent('Oct 1, 2026')
  })

  it('shows a useful empty state when there are no inspections', async () => {
    stubHistory(() => Response.json([]))
    signInAs('owner')
    renderApp('/my-store/inspections')
    expect(await screen.findByText('No inspections recorded for this store')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Back' })).toHaveAttribute('href', '/my-store')
  })

  it('shows a loading state and then the history', async () => {
    let finish
    stubHistory(() => new Promise((resolve) => { finish = resolve }))
    signInAs('owner')
    renderApp('/my-store/inspections')
    expect(screen.getByText('Loading your inspection history…')).toBeInTheDocument()
    finish(Response.json([summary({ violationCount: 3 })]))
    expect(await screen.findByText('3 violations')).toBeInTheDocument()
    expect(screen.queryByText('Loading your inspection history…')).not.toBeInTheDocument()
  })

  it('offers a retry when a history request fails', async () => {
    let failures = 1
    const { fetch } = stubHistory(() => failures-- > 0 ? new Response('', { status: 503 }) : null)
    signInAs('owner')
    const { user } = renderApp('/my-store/inspections')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Inspections' })).toBeInTheDocument()
    expect(requestsTo(fetch, '/api/my-store/inspections')).toHaveLength(2)
  })

  it('links inspection rows to their owner detail pages', async () => {
    stubApi({ today: TODAY })
    await openHistory()
    const row = within(historyPanel()).getAllByRole('listitem')[0]
    expect(within(row).getByRole('link')).toHaveAttribute('href', '/my-store/inspections/3')
  })
})

describe('violationsText', () => {
  it('words zero, one and several violations', () => {
    expect(violationsText(0)).toBe('No violations')
    expect(violationsText(1)).toBe('1 violation')
    expect(violationsText(6)).toBe('6 violations')
  })
})
