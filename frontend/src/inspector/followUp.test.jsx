import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

const RAW_MEAT = /Raw meat is stored below/

async function submitStillFlagged() {
  stubApi({ today: '2026-11-15' })
  signInAs('inspector')
  const { user } = renderApp('/tickets')

  await user.click(await screen.findByRole('tab', { name: 'Follow-up' }))
  const scheduled = await screen.findByRole('list', { name: 'Follow-up' })
  await user.click(within(scheduled).getByRole('link', { name: /View visit/ }))
  await screen.findByRole('heading', { level: 2, name: RAW_MEAT })
  await user.click(screen.getByRole('radio', { name: /Violation/ }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Complete follow-up inspection' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Complete follow-up inspection' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Inspection submitted.')
  return user
}

describe('US 7 Record a follow-up inspection', () => {
  it('AC 7.3: completing the scheduled visit resolves the issue and adds it to history', async () => {
    stubApi({ today: '2026-11-15' })
    signInAs('inspector')
    const { user } = renderApp('/tickets')

    await user.click(await screen.findByRole('tab', { name: 'Follow-up' }))
    const scheduled = await screen.findByRole('list', { name: 'Follow-up' })
    expect(scheduled).toHaveTextContent(RAW_MEAT)
    await user.click(within(scheduled).getByRole('link', { name: /View visit/ }))

    await screen.findByRole('heading', { level: 2, name: RAW_MEAT })
    await user.click(screen.getByRole('radio', { name: /Pass/ }))
    // A fixed issue can have a note too. The owner sees it on the ticket.
    await user.type(screen.getByLabelText('Inspector notes'), 'Moved to the bottom shelf.')
    await user.tab()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Complete follow-up inspection' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Complete follow-up inspection' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Inspection submitted.')
    expect(screen.queryByRole('button', { name: 'Complete follow-up inspection' })).not.toBeInTheDocument()

    expect(screen.getByText('Moved to the bottom shelf.')).toBeInTheDocument()
    expect(screen.getByText('Follow-up inspection')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to Inspection History' }))
    expect(await screen.findByRole('link', { name: /Nov 15, 2026/ })).toBeInTheDocument()
  })

  it('AC 7.3: an issue that is still not fixed links to its ticket and cannot get a second one', async () => {
    const user = await submitStillFlagged()

    expect(screen.queryByRole('button', { name: /Create ticket/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'View the remediation ticket' }))
    const issue = await screen.findByRole('region', { name: 'Flagged issue' })
    expect(issue).toHaveTextContent(RAW_MEAT)
    expect(within(issue).getByText('Rejected')).toBeInTheDocument()
  })

  it('AC 7.3: an issue that is still not fixed is not offered or counted under "Needs ticket"', async () => {
    await submitStillFlagged()

    const filters = screen.getByRole('group', { name: 'Filter checklist' })
    expect(within(filters).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'All (1)',
      'Flagged (1)',
    ])
    expect(screen.getByRole('list', { name: 'Checklist' })).not.toHaveTextContent('Action needed')
  })
})
