import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

async function openOverdueTickets() {
  stubApi({ today: '2026-11-02' })
  signInAs('inspector')
  const { user } = renderApp('/tickets')
  await user.click(await screen.findByRole('tab', { name: /Overdue/i }))
  return screen.findByRole('list', { name: 'Overdue' })
}

describe('US 11 Track overdue remediation', () => {
  it('lists overdue tickets with the store, issue, and deadline', async () => {
    const overdue = await openOverdueTickets()
    expect(within(overdue).getAllByRole('listitem')).toHaveLength(1)
    expect(overdue).toHaveTextContent('Blue Plate Diner')
    expect(overdue).toHaveTextContent('Walk-in cooler read 48°F.')
    expect(overdue).toHaveTextContent('Due Oct 31, 2026')
    expect(overdue).toHaveTextContent('Overdue')
  })

  it('does not include an approved ticket whose deadline passed', async () => {
    const overdue = await openOverdueTickets()
    expect(overdue).not.toHaveTextContent('Mouse droppings behind the dry-storage shelf.')
    expect(overdue).toHaveTextContent('Walk-in cooler read 48°F.')
  })

  it('does not include a ticket due today', async () => {
    const overdue = await openOverdueTickets()
    expect(overdue).not.toHaveTextContent('No paper towels at the prep sink.')
    expect(overdue).toHaveTextContent('Walk-in cooler read 48°F.')
  })
})
