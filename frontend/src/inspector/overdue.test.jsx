import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

function openTickets() {
  stubApi({ today: '2026-11-02' })
  signInAs('inspector')
  return renderApp('/tickets')
}

describe('US 11 Track overdue remediation', () => {
  it('AC 11.1: lists each overdue ticket with its store, issue, deadline and days overdue', async () => {
    openTickets()

    const overdue = await screen.findByRole('list', { name: 'Overdue tickets' })
    expect(within(overdue).getByRole('listitem')).toHaveTextContent('Blue Plate Diner')
    expect(overdue).toHaveTextContent('Walk-in cooler read 48°F.')
    expect(overdue).toHaveTextContent('Oct 31, 2026')
    expect(overdue).toHaveTextContent('2 days overdue')
  })

  it('AC 11.2: an approved ticket past its deadline is not listed', async () => {
    openTickets()

    const overdue = await screen.findByRole('list', { name: 'Overdue tickets' })
    expect(overdue).not.toHaveTextContent('Mouse droppings behind the dry-storage shelf.')
    expect(overdue).toHaveTextContent('Walk-in cooler read 48°F.')
  })

  it('AC 11.3: a ticket due today is not listed', async () => {
    openTickets()

    const overdue = await screen.findByRole('list', { name: 'Overdue tickets' })
    expect(overdue).not.toHaveTextContent('No paper towels at the prep sink.')
    expect(overdue).toHaveTextContent('Walk-in cooler read 48°F.')
  })
})
