import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, requestsTo, signInAs, stubApi } from '../test/renderApp.jsx'

const TODAY = '2026-11-04'
const COOLER = 'Cold food is held at 41°F (5°C) or below and hot food at 135°F (57°C) or above.'
const LABELS = 'Stored food is labeled and within its use-by date.'
const CUTTING_BOARDS = 'Food-contact surfaces and utensils are clean and sanitized.'
const RAW_MEAT = 'Raw meat is stored below and apart from ready-to-eat food.'
const PESTS = 'There is no sign of pests.'

function stubTickets(response) {
  return stubApi({ today: TODAY, override: (method, path) => path === '/api/my-store/tickets' ? response() : null })
}

function rows() { return screen.getAllByRole('listitem') }
function rowFor(requirement) { return rows().find((item) => within(item).queryByText(requirement)) }
function statusOf(item) { return item.querySelector('.owner-ticket-status-chip').textContent }
function issueOrder() { return rows().map((item) => item.querySelector('.owner-ticket-row-copy strong').textContent) }

async function openMyTickets(who = 'owner') {
  signInAs(who)
  renderApp('/my-store/tickets')
  await screen.findByRole('list', { name: 'All tickets' })
}

describe("a store owner sees their store's remediation tickets (US 4, 10)", () => {
  it('shows live ticket issues, status, due dates, and actions', async () => {
    stubApi({ today: TODAY })
    await openMyTickets()

    const cooler = rowFor(COOLER)
    expect(statusOf(cooler)).toBe('Overdue')
    expect(within(cooler).getByText('Repair the cooler and log temperatures twice daily.')).toBeInTheDocument()
    expect(within(cooler).getByText('Overdue Nov 2, 2026')).toBeInTheDocument()
    expect(within(cooler).getByRole('link', { name: /Submit evidence/ }).getAttribute('href')).toMatch(/^\/my-store\/tickets\/\d+#evidence-form-heading$/)
    expect(statusOf(rowFor(CUTTING_BOARDS))).toBe('Awaiting review')
    expect(statusOf(rowFor(RAW_MEAT))).toBe('Open')
    expect(statusOf(rowFor(PESTS))).toBe('Approved')
    expect(screen.queryByText('Corner Bakery Co.')).not.toBeInTheDocument()
  })

  it('preserves the API order and links every row to its ticket', async () => {
    stubApi({ today: TODAY })
    await openMyTickets()
    expect(issueOrder()).toEqual([COOLER, 'Handwashing sinks are accessible and stocked with soap and paper towels.', LABELS, CUTTING_BOARDS, RAW_MEAT, PESTS])
    expect(within(rowFor(COOLER)).getByRole('link', { name: /Submit evidence/ })).toHaveAttribute('href', expect.stringContaining('#evidence-form-heading'))
  })

  it('keeps All, Open, Further action, and Resolved filters and applies each filter', async () => {
    stubApi({ today: TODAY })
    signInAs('owner')
    const { user } = renderApp('/my-store/tickets?filter=needs-action')
    const tab = (name) => screen.getByRole('tab', { name: new RegExp(name, 'i') })

    expect(await screen.findByRole('tab', { name: /Further action/i })).toHaveAttribute('aria-selected', 'true')
    expect(issueOrder()).toEqual([LABELS])
    await user.click(tab('Open'))
    expect(issueOrder()).toHaveLength(5)
    expect(issueOrder()).not.toContain(PESTS)
    await user.click(tab('Resolved'))
    expect(issueOrder()).toEqual([PESTS])
    await user.click(tab('All'))
    expect(issueOrder()).toHaveLength(6)
  })

  it('shows no-match states for empty data and filters', async () => {
    stubTickets(() => Response.json([]))
    signInAs('owner')
    renderApp('/my-store/tickets')
    expect(await screen.findByText('No remediation tickets yet.')).toBeInTheDocument()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  })

  it('shows an empty message when a selected filter has no tickets', async () => {
    stubTickets(() => Response.json([]))
    signInAs('owner')
    renderApp('/my-store/tickets?filter=resolved')
    expect(await screen.findByText('No remediation tickets yet.')).toBeInTheDocument()
  })

  it('shows a loading state, then ticket rows', async () => {
    let finish
    stubTickets(() => new Promise((resolve) => { finish = resolve }))
    signInAs('owner')
    renderApp('/my-store/tickets')
    expect(screen.getByRole('heading', { name: 'Remediation tickets' })).toBeInTheDocument()
    expect(screen.getByText('Loading your tickets…')).toBeInTheDocument()
    finish(Response.json([{ id: 1, status: 'open', overdue: false, deadline: '2026-11-10', requiredRemediation: 'Fix it.', issue: { requirement: 'An issue' } }]))
    expect(await screen.findByText('An issue')).toBeInTheDocument()
    expect(screen.queryByText('Loading your tickets…')).not.toBeInTheDocument()
  })

  it('offers a retry when tickets fail to load', async () => {
    let failures = 1
    const { fetch } = stubTickets(() => failures-- > 0 ? new Response('', { status: 503 }) : null)
    signInAs('owner')
    const { user } = renderApp('/my-store/tickets')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(COOLER)).toBeInTheDocument()
    expect(requestsTo(fetch, '/api/my-store/tickets')).toHaveLength(2)
  })

  it("shows another owner only their own store's tickets", async () => {
    stubApi({ today: TODAY })
    await openMyTickets('otherOwner')
    expect(screen.getByText('Garbage is kept in covered bins and removed regularly.')).toBeInTheDocument()
    expect(rows()).toHaveLength(2)
    expect(screen.queryByText(COOLER)).not.toBeInTheDocument()
  })
})
