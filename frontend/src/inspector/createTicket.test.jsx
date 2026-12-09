import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MOCK_TOKENS } from '../../mock/seed.js'
import { localToday } from '../owner/dates.js'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

const REMEDIATION = 'Require hair restraints on every shift.'

function openSixViolationInspection() {
  const { fetch } = stubApi()
  signInAs('inspector')
  return { ...renderApp('/stores/1/inspections'), fetch }
}

describe('US 3 Create a remediation ticket', () => {
  it('AC 3.1: a flagged issue without a ticket gets one the owner can be shown', async () => {
    const { user } = openSixViolationInspection()

    await user.click(await screen.findByRole('link', { name: /6 violations/ }))
    const issue = await screen.findByText('Food handlers wear clean clothing and hair restraints.')
    const card = issue.closest('li')
    await user.type(within(card).getByLabelText('Required remediation'), REMEDIATION)
    await user.type(within(card).getByLabelText('Deadline'), '2099-06-01')
    await user.click(within(card).getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Ticket created. The store owner can see it.',
    )
    const saved = issue.closest('li')
    expect(await within(saved).findByText('Jun 1, 2099')).toBeInTheDocument()
    expect(saved).toHaveTextContent(REMEDIATION)
    expect(within(saved).queryByRole('button', { name: 'Create ticket' })).not.toBeInTheDocument()
  })

  it('AC 3.2: a missing deadline does not create the ticket', async () => {
    const { user } = openSixViolationInspection()

    await user.click(await screen.findByRole('link', { name: /6 violations/ }))
    const issue = await screen.findByText('Food handlers wear clean clothing and hair restraints.')
    const card = issue.closest('li')
    await user.type(within(card).getByLabelText('Required remediation'), REMEDIATION)
    await user.click(within(card).getByRole('button', { name: 'Create ticket' }))

    expect(within(card).getByText('A deadline is required.')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Create ticket' })).toBeInTheDocument()
  })

  it('AC 3.1: a deadline in the past is not valid and does not create the ticket', async () => {
    const { user, fetch } = openSixViolationInspection()

    await user.click(await screen.findByRole('link', { name: /6 violations/ }))
    const issue = await screen.findByText('Food handlers wear clean clothing and hair restraints.')
    const card = issue.closest('li')
    await user.type(within(card).getByLabelText('Required remediation'), REMEDIATION)
    await user.type(within(card).getByLabelText('Deadline'), '2020-01-01')
    await user.click(within(card).getByRole('button', { name: 'Create ticket' }))

    expect(within(card).getByLabelText('Deadline')).toHaveAccessibleDescription(
      'The deadline must be today or later.',
    )
    expect(within(card).getByLabelText('Deadline')).toHaveFocus()
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/ticket'))).toHaveLength(0)
  })

  it('AC 3.1: a deadline of today is valid', async () => {
    const { user } = openSixViolationInspection()

    await user.click(await screen.findByRole('link', { name: /6 violations/ }))
    const issue = await screen.findByText('Food handlers wear clean clothing and hair restraints.')
    const card = issue.closest('li')
    await user.type(within(card).getByLabelText('Required remediation'), REMEDIATION)
    await user.type(within(card).getByLabelText('Deadline'), localToday())
    await user.click(within(card).getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Ticket created.')
  })

  it('AC 3.1: "Needs ticket" counts and shows only the flagged issues without a ticket', async () => {
    const { user } = openSixViolationInspection()

    await user.click(await screen.findByRole('link', { name: /6 violations/ }))
    const filters = await screen.findByRole('group', { name: 'Filter checklist' })
    expect(within(filters).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'All (8)',
      'Flagged (6)',
      'Needs ticket (1)',
    ])
    await user.click(within(filters).getByRole('button', { name: 'Needs ticket (1)' }))

    const card = within(screen.getByRole('list', { name: 'Checklist' })).getByRole('listitem')
    expect(card).toHaveTextContent('Food handlers wear clean clothing and hair restraints.')

    // With its last ticket created the filter is gone, so the whole checklist is back.
    await user.type(within(card).getByLabelText('Required remediation'), REMEDIATION)
    await user.type(within(card).getByLabelText('Deadline'), '2099-06-01')
    await user.click(within(card).getByRole('button', { name: 'Create ticket' }))
    expect(await screen.findByText('Jun 1, 2099')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All (8)', pressed: true })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Needs ticket/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Checklist' })).getAllByText(/^(Compliant|Flagged)$/)).toHaveLength(8)
  })

  it('AC 3.1: shows the new ticket on a draft that was opened by its address and just submitted', async () => {
    const { backend } = stubApi()
    signInAs('inspector')
    const authorization = `Bearer ${MOCK_TOKENS.inspector}`
    const draft = backend.handle('POST', '/api/stores/3/inspections', {}, { authorization }).body
    const { user } = renderApp(`/inspections/${draft.id}`)

    const checkpoints = await screen.findByRole('complementary', { name: 'Inspection checkpoints' })
    const steps = Array.from(checkpoints.querySelectorAll('button'))
    for (const [index, step] of steps.entries()) {
      await user.click(step)
      await user.click(screen.getByRole('radio', { name: index === 0 ? /Violation/ : /Pass/ }))
      await waitFor(() => expect(screen.getByRole('button', { name: /Save & continue|Submit inspection/ })).toBeEnabled())
    }
    await user.click(screen.getByRole('button', { name: 'Submit inspection' }))

    await user.type(await screen.findByLabelText('Required remediation'), REMEDIATION)
    await user.type(screen.getByLabelText('Deadline'), '2099-06-01')
    await user.click(screen.getByRole('button', { name: 'Create ticket' }))

    expect(await screen.findByText('Jun 1, 2099')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Creat/ })).not.toBeInTheDocument()
  })
})
