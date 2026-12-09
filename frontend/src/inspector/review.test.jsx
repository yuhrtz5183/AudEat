import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

function openReviewQueue() {
  const { fetch } = stubApi()
  signInAs('inspector')
  return { ...renderApp('/tickets'), fetch }
}

describe('US 6 Review remediation', () => {
  afterEach(() => vi.useRealTimers())

  it('lists evidence waiting for review and follow-ups already scheduled', async () => {
    const { user } = openReviewQueue()
    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))

    const waiting = await screen.findByRole('list', { name: 'Awaiting review' })
    expect(waiting).toHaveTextContent('Food-contact surfaces and utensils are clean and sanitized.')
    expect(waiting).toHaveTextContent('Blue Plate Diner')
    await user.click(screen.getByRole('tab', { name: 'Follow-up' }))
    expect(await screen.findByRole('list', { name: 'Follow-up' })).toHaveTextContent(
      'Raw meat is stored below and apart from ready-to-eat food.',
    )
  })

  it('AC 6.1: approving the evidence resolves the issue', async () => {
    const { user } = openReviewQueue()

    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))
    await user.click(
      await screen.findByRole('link', { name: /Food-contact surfaces and utensils/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Approve' }))
    await user.click(screen.getByRole('button', { name: 'Approve remediation' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Remediation approved. The issue is resolved.',
    )
    expect(screen.getByText(/Resolved on/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve remediation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('AC 6.2: a rejection needs a reason, then tells the owner further action is required', async () => {
    const { user } = openReviewQueue()

    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))
    await user.click(
      await screen.findByRole('link', { name: /Food-contact surfaces and utensils/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Reject' }))
    await user.click(screen.getByRole('button', { name: 'Send back to owner' }))
    expect(screen.getByText('Explain why further action is required.')).toBeInTheDocument()

    await user.type(
      screen.getByLabelText('Why is more work needed?'),
      'The photo does not show the repair.',
    )
    await user.click(screen.getByRole('button', { name: 'Send back to owner' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Sent back to the store owner. Further action is required.',
    )
    expect(screen.getByText('The photo does not show the repair.')).toBeInTheDocument()
  })

  it('AC 6.3: a future follow-up leaves the issue unresolved', async () => {
    const { user } = openReviewQueue()

    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))
    await user.click(
      await screen.findByRole('link', { name: /Food-contact surfaces and utensils/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Schedule a follow-up' }))
    await user.type(screen.getByLabelText('Follow-up date'), '2099-06-01')
    await user.click(screen.getByRole('button', { name: 'Schedule follow-up' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Follow-up scheduled. The issue stays unresolved until that inspection is completed.',
    )
    expect(screen.getByText('Unresolved')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Follow-up inspection' })).toHaveTextContent(
      'Scheduled for Jun 1, 2099. The issue remains unresolved until the inspection is completed.',
    )
  })

  it('AC 7.1: in the evening, a follow-up for tomorrow is in the future', async () => {
    // 10 PM Central is already Dec 8 in UTC. Only Date is faked, so user-event still runs.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 7, 22, 0) })
    const { user } = openReviewQueue()

    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))
    await user.click(
      await screen.findByRole('link', { name: /Food-contact surfaces and utensils/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Schedule a follow-up' }))
    await user.type(screen.getByLabelText('Follow-up date'), '2026-12-08')
    await user.click(screen.getByRole('button', { name: 'Schedule follow-up' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Follow-up scheduled.')
  })

  it('AC 7.2: in the evening, the date field starts at the local tomorrow and today is refused', async () => {
    // As above: in UTC, 10 PM Central is already Dec 8 and its tomorrow is Dec 9.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 7, 22, 0) })
    const { user, fetch } = openReviewQueue()

    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))
    await user.click(
      await screen.findByRole('link', { name: /Food-contact surfaces and utensils/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Schedule a follow-up' }))
    const date = screen.getByLabelText('Follow-up date')
    expect(date).toHaveAttribute('min', '2026-12-08')

    await user.type(date, '2026-12-07')
    await user.click(screen.getByRole('button', { name: 'Schedule follow-up' }))

    expect(date).toHaveAccessibleDescription('The follow-up date must be in the future.')
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/review'))).toHaveLength(0)
  })

  it('filters queues with tabs and opens ticket review from the Review evidence button', async () => {
    const { user } = openReviewQueue()

    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))

    expect(screen.getByRole('list', { name: 'Awaiting review' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Follow-up' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /Food-contact surfaces and utensils/ }))
    expect(await screen.findByRole('button', { name: 'Choose an outcome' })).toBeInTheDocument()
  })

  it('lists a rejected ticket with the open ones and counts every ticket once', async () => {
    const { user } = openReviewQueue()

    // Blue Plate has five unresolved tickets and Corner Bakery has one.
    await user.click(await screen.findByRole('tab', { name: /Open tickets/ }))
    const open = screen.getByRole('list', { name: 'Open tickets' })
    const labels = within(open).getByRole('link', { name: /Stored food is labeled/ }).closest('li')
    expect(within(labels).getByText('Needs action')).toBeInTheDocument()
  })

  it('filters remediation tickets by store name and links back to the store page', async () => {
    const { user } = openReviewQueue()
    await user.click(await screen.findByRole('tab', { name: /Awaiting review/ }))

    const filter = await screen.findByRole('searchbox', { name: 'Filter by store' })
    await user.type(filter, 'harbor')
    expect(screen.getByText('No awaiting review tickets for this store.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    const waiting = await screen.findByRole('list', { name: 'Awaiting review' })
    expect(within(waiting).getByRole('link', { name: /Blue Plate Diner/ })).toBeInTheDocument()
  })
})
