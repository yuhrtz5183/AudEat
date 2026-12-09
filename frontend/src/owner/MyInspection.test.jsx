import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { startRegular } from '../../mock/data.js'
import { CHECKLIST, MOCK_USERS } from '../../mock/seed.js'
import { renderApp, requestsTo, signInAs, stubApi } from '../test/renderApp.jsx'

// The seed is relative to today, so pin it to get fixed dates (DESIGN §5).
const TODAY = '2026-11-04'

/** The store's seeded inspection on `date`. */
function seededInspection(backend, storeId, date) {
  return backend.db.inspections.find(
    (row) => String(row.storeId) === String(storeId) && row.inspectionDate === date,
  )
}

/** Blue Plate's latest inspection: six issues, five of them with a ticket. */
function openLatest(options = {}) {
  const api = stubApi({ today: TODAY, ...options })
  const inspection = seededInspection(api.backend, 1, '2026-10-25')
  signInAs('owner')
  const view = renderApp(`/my-store/inspections/${inspection.id}`)
  return { ...api, ...view, inspection }
}

/** The checklist's own items; some also hold a list of photos. */
async function findLines() {
  return [...(await screen.findByRole('list', { name: 'Inspection checklist' })).children]
}

/** Each checklist line as [numbered requirement, result], in page order. */
async function findChecklist() {
  return (await findLines()).map((line) => [
    within(line).getByRole('heading', { level: 2 }).textContent,
    within(line).getByText(/^(Compliant|Flagged)$/).textContent,
  ])
}

/** The checklist as the page shows it: every line but the flagged numbers is compliant. */
function expectedChecklist(...flagged) {
  return CHECKLIST.map((requirement, index) => [
    `${index + 1}. ${requirement}`,
    flagged.includes(index + 1) ? 'Flagged' : 'Compliant',
  ])
}

describe("a store owner opens one of their store's inspections (US 9)", () => {
  it('opens from the history and shows the date, the inspector and every checklist line in order', async () => {
    const { backend, fetch } = stubApi({ today: TODAY })
    const inspection = seededInspection(backend, 1, '2026-10-25')
    signInAs('owner')
    const { user } = renderApp('/my-store/inspections')
    await screen.findByRole('heading', { name: 'Inspections' })
    const history = screen.getByRole('heading', { name: 'Inspections' }).closest('section').querySelector('ul')
    const newest = within(history).getAllByRole('listitem')[0]
    expect(within(newest).getByText('Oct 25, 2026')).toBeInTheDocument()

    await user.click(within(newest).getByRole('link'))

    expect(await findChecklist()).toEqual(expectedChecklist(1, 2, 3, 4, 5, 7))
    expect(screen.getByTestId('location')).toHaveTextContent(
      new RegExp(`^/my-store/inspections/${inspection.id}$`),
    )
    expect(requestsTo(fetch, `/api/my-store/inspections/${inspection.id}`)).toHaveLength(1)
    // The inspector's endpoint refuses owners (AC 9.2).
    expect(requestsTo(fetch, `/api/inspections/${inspection.id}`)).toHaveLength(0)
    expect(screen.getByRole('heading', { level: 1, name: 'Blue Plate Diner' })).toBeInTheDocument()
    expect(screen.getByText('Oct 25, 2026').closest('p')).toHaveTextContent(
      /^Oct 25, 2026 · Ivy Inspector$/,
    )
    expect(screen.getByText('2 of 8 compliant')).toBeInTheDocument()
    expect(screen.getByText('6 flagged')).toBeInTheDocument()
    expect(screen.queryByText('Follow-up inspection')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to inspection history' })).toHaveAttribute(
      'href',
      '/my-store/inspections',
    )
  })

  it("shows each flagged issue's inspector note, and none on a compliant line", async () => {
    openLatest()

    const notes = (await findLines()).map(
      (line) => within(line).queryByText('Inspector note')?.nextElementSibling.textContent ?? null,
    )
    expect(notes).toEqual([
      'Walk-in cooler read 48°F.',
      'Raw chicken stored above salad greens.',
      'No paper towels at the prep sink.',
      'Prep cook working without a hair restraint.',
      'Cutting boards stained and not sanitized.',
      null,
      'Unlabeled containers in the walk-in.',
      null,
    ])
  })

  it('shows every photo of an issue on that issue, and opens one full size', async () => {
    const api = stubApi({ today: TODAY })
    const inspection = seededInspection(api.backend, 1, '2026-10-25')
    const cooler = api.backend.db.inspectionResults.find(
      (row) => row.inspectionId === inspection.id && row.requirementId === 1,
    )
    const seeded = api.backend.db.photos.find((row) => row.resultId === cooler.id)
    const extra = api.backend.db.insert('photos', { ...seeded, id: undefined })
    signInAs('owner')
    const { user } = renderApp(`/my-store/inspections/${inspection.id}`)

    const [line, ...others] = await findLines()
    const photos = within(line).getByRole('list', { name: 'Inspection photos' })
    await waitFor(() => expect(within(photos).getAllByRole('img')).toHaveLength(2))
    for (const { id } of [seeded, extra]) {
      expect(requestsTo(api.fetch, `/api/photos/${id}`)).toHaveLength(1)
    }
    for (const other of others) {
      expect(within(other).queryByRole('list', { name: 'Inspection photos' })).not.toBeInTheDocument()
    }
    // Only the issue's photos, not the evidence the owner sent for its tickets.
    expect(screen.getAllByRole('img')).toHaveLength(2)
    expect(screen.queryByText('Photo unavailable')).not.toBeInTheDocument()

    const thumbnail = within(photos).getAllByRole('img')[1]
    await user.click(within(photos).getAllByRole('button', { name: /^View full photo/ })[1])
    const preview = screen.getByRole('dialog')
    expect(within(preview).getByRole('img')).toHaveAttribute('src', thumbnail.getAttribute('src'))
    await user.click(within(preview).getByRole('button', { name: 'Close photo preview' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('links each issue that has a ticket to that ticket', async () => {
    const { backend, fetch, user } = openLatest()

    const ticketOf = (requiredRemediation) =>
      backend.db.remediationTickets.find((row) => row.requiredRemediation === requiredRemediation)
    const lines = await findLines()
    const expected = [
      'Repair the cooler and log temperatures twice daily.',
      'Store raw meat on the bottom shelf, below ready-to-eat food.',
      'Restock the prep sink and check it at every shift change.',
      null, // Flagged, but the inspector has not created its ticket yet.
      'Replace the stained cutting boards and sanitize them after each use.',
      null,
      'Label and date every container in the walk-in.',
      null,
    ]
    expect(lines).toHaveLength(expected.length)
    for (const [index, remediation] of expected.entries()) {
      const line = within(lines[index])
      if (remediation === null) {
        expect(line.queryByText('Remediation')).not.toBeInTheDocument()
        expect(line.queryByRole('link')).not.toBeInTheDocument()
      } else {
        expect(line.getByText(remediation)).toBeInTheDocument()
        expect(line.getByRole('link', { name: /^View ticket/ })).toHaveAttribute(
          'href',
          `/my-store/tickets/${ticketOf(remediation).id}`,
        )
      }
    }

    await user.click(within(lines[6]).getByRole('link', { name: /^View ticket/ }))

    const ticket = ticketOf(expected[6])
    expect(await screen.findByText(expected[6])).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Remediation ticket' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(
      new RegExp(`^/my-store/tickets/${ticket.id}$`),
    )
    expect(requestsTo(fetch, `/api/my-store/tickets/${ticket.id}`)).toHaveLength(1)
  })

  it('filters the checklist to the flagged issues, which keep their numbers, and back', async () => {
    const { user } = openLatest()
    const all = await findChecklist()
    const filters = within(screen.getByRole('group', { name: 'Filter checklist' }))
    expect(filters.getByRole('button', { name: 'All (8)', pressed: true })).toBeInTheDocument()

    await user.click(filters.getByRole('button', { name: 'Flagged (6)', pressed: false }))

    expect(await findChecklist()).toEqual(
      expectedChecklist(1, 2, 3, 4, 5, 7).filter(([, result]) => result === 'Flagged'),
    )
    expect(filters.getByRole('button', { name: 'Flagged (6)', pressed: true })).toBeInTheDocument()
    // The summary still counts the whole inspection.
    expect(screen.getByText('2 of 8 compliant')).toBeInTheDocument()

    await user.click(filters.getByRole('button', { name: 'All (8)', pressed: false }))
    expect(await findChecklist()).toEqual(all)
  })

  it('shows an inspection without violations as all compliant, with nothing to filter', async () => {
    const { backend } = stubApi({ today: TODAY })
    signInAs('owner')
    renderApp(`/my-store/inspections/${seededInspection(backend, 1, '2026-10-05').id}`)

    expect(await findChecklist()).toEqual(expectedChecklist())
    expect(screen.getByText('8 of 8 compliant')).toBeInTheDocument()
    expect(screen.queryByText(/flagged/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Filter checklist' })).not.toBeInTheDocument()
  })

  it('marks a completed follow-up and shows its one line', async () => {
    const { backend } = stubApi({ today: TODAY })
    signInAs('otherOwner')
    renderApp(`/my-store/inspections/${seededInspection(backend, 3, '2026-10-05').id}`)

    expect(await findChecklist()).toEqual([['1. There is no sign of pests.', 'Compliant']])
    expect(screen.getByRole('heading', { level: 1, name: 'Corner Bakery Co.' })).toBeInTheDocument()
    expect(screen.getByText('Follow-up inspection')).toBeInTheDocument()
    expect(screen.getByText('1 of 1 compliant')).toBeInTheDocument()
    expect(screen.getByText('No flies seen; drain cleaned.')).toBeInTheDocument()
  })

  it("AC 9.2: another store's inspection, a draft, an unsubmitted follow-up and an unknown id are all the same not found", async () => {
    const { backend, fetch } = stubApi({ today: TODAY })
    const { db } = backend
    const draft = startRegular(db, db.stores[0], MOCK_USERS.inspector, TODAY, `${TODAY}T15:00:00Z`)
    const followUp = seededInspection(backend, 1, '2026-11-06')
    for (const { id } of [draft, followUp]) {
      const line = db.inspectionResults.find((row) => row.inspectionId === id)
      Object.assign(line, { compliant: false, comment: 'Not submitted yet.' })
    }
    const foreign = seededInspection(backend, 3, '2026-10-30')
    expect([foreign.status, draft.status, followUp.status]).toEqual(['submitted', 'draft', 'draft'])

    signInAs('owner')
    const pages = []
    for (const id of [foreign.id, draft.id, followUp.id, 999]) {
      const { unmount } = renderApp(`/my-store/inspections/${id}`)
      expect(await screen.findByText('Inspection not found.')).toBeInTheDocument()
      expect(requestsTo(fetch, `/api/my-store/inspections/${id}`)).toHaveLength(1)
      expect(screen.queryByRole('list', { name: 'Inspection checklist' })).not.toBeInTheDocument()
      expect(screen.queryByText(/Corner Bakery|Dumpster lid|Not submitted yet|Ivy Inspector/)).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Back to inspection history' })).toHaveAttribute(
        'href',
        '/my-store/inspections',
      )
      pages.push(screen.getByRole('main').innerHTML)
      unmount()
    }
    expect(new Set(pages).size).toBe(1)
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/api/photos/'))).toBe(false)
  })

  it.each([
    ['an id that is not a number', 'abc'],
    ['a number with more after it', '3abc'],
    // The router decodes %2F, so this id would otherwise resolve to /api/my-store.
    ['a crafted id that points at another API path', '..%2F..%2Fmy-store'],
  ])('%s is not found, and nothing is requested', async (name, id) => {
    const { fetch } = stubApi({ today: TODAY })
    signInAs('owner')
    renderApp(`/my-store/inspections/${id}`)

    expect(await screen.findByText('Inspection not found.')).toBeInTheDocument()
    expect(screen.queryByText('Loading inspection…')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('AC 15.2: an inspector is returned to the store list, and nothing is requested', async () => {
    const { backend, fetch } = stubApi({ today: TODAY })
    const { id } = seededInspection(backend, 1, '2026-10-25')
    signInAs('inspector')
    renderApp(`/my-store/inspections/${id}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Registered stores' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/stores$/)
    expect(requestsTo(fetch, `/api/my-store/inspections/${id}`)).toHaveLength(0)
  })

  it('AC 13.3: a signed-out visitor is sent to log in, and nothing is requested', async () => {
    const { backend, fetch } = stubApi({ today: TODAY })
    const { id } = seededInspection(backend, 1, '2026-10-25')
    renderApp(`/my-store/inspections/${id}`)

    expect(await screen.findByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/login$/)
    expect(requestsTo(fetch, `/api/my-store/inspections/${id}`)).toHaveLength(0)
  })

  it('shows a loading message, then the inspection', async () => {
    let finish
    openLatest({
      override: (method, path) =>
        path.startsWith('/api/my-store/inspections/')
          ? new Promise((resolve) => { finish = resolve })
          : null,
    })

    expect(screen.getByText('Loading inspection…')).toBeInTheDocument()
    expect(screen.queryByText('Inspection not found.')).not.toBeInTheDocument()

    // A null override falls through to the mock, which answers with the seeded inspection.
    finish(null)
    expect(await findLines()).toHaveLength(8)
    expect(screen.queryByText('Loading inspection…')).not.toBeInTheDocument()
  })

  it('says when the inspection fails to load, which is not the same as not found', async () => {
    openLatest({
      override: (method, path) =>
        path.startsWith('/api/my-store/inspections/') ? new Response('', { status: 503 }) : null,
    })

    expect(
      await screen.findByText("Couldn't load this inspection.", { exact: false }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Inspection not found.')).not.toBeInTheDocument()
    expect(screen.queryByText('Loading inspection…')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Inspection checklist' })).not.toBeInTheDocument()
  })
})
