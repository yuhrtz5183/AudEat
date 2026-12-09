import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

function openStores() {
  stubApi()
  signInAs('inspector')
  return renderApp('/stores')
}

async function storeSearch() { return screen.findByRole('searchbox', { name: 'Search stores' }) }

describe('inspector store registry and profile (US 14)', () => {
  it('lists stores and opens a selected store profile', async () => {
    const { user } = openStores()
    const list = await screen.findByRole('list', { name: 'Stores' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    await user.click(within(list).getByRole('link', { name: /Harbor Noodle House/ }))

    expect(screen.getByTestId('location')).toHaveTextContent('/stores/2')
    expect(screen.getByRole('heading', { name: 'Harbor Noodle House' })).toBeInTheDocument()
    expect(screen.getByText('88 Wharf Ave')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start an inspection' })).toHaveAttribute('href', '/stores/2/inspections/new')
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/stores/2/inspections')
  })

  it('filters stores by a case-insensitive name or address query', async () => {
    const { user } = openStores()
    const list = await screen.findByRole('list', { name: 'Stores' })
    await user.type(await storeSearch(), 'bAkEr')
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(within(list).getByRole('link', { name: /Corner Bakery Co\./ })).toHaveAttribute('href', '/stores/3')

    await user.clear(await storeSearch())
    await user.type(await storeSearch(), 'wharf')
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(within(list).getByRole('link', { name: /Harbor Noodle House/ })).toBeInTheDocument()
  })

  it('shows a no-match state when the query does not match any store', async () => {
    const { user } = openStores()
    await user.type(await storeSearch(), 'no matching store')
    expect(await screen.findByRole('status')).toHaveTextContent('No stores match your search')
    expect(screen.queryByRole('list', { name: 'Stores' })).not.toBeInTheDocument()
  })

  it('shows latest inspection and open ticket panels for a store', async () => {
    stubApi()
    signInAs('inspector')
    renderApp('/stores/1')
    expect(await screen.findByRole('heading', { name: 'Blue Plate Diner' })).toBeInTheDocument()
    expect(await screen.findByText('Corrective action required')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Recent inspections' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Open tickets' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Cold food is held/ })).toHaveAttribute('href', expect.stringMatching(/^\/tickets\/\d+$/))
  })

  it('keeps the selected store through inspection and history navigation', async () => {
    stubApi()
    signInAs('inspector')
    const { user } = renderApp('/stores/2')
    await user.click(await screen.findByRole('link', { name: 'Start an inspection' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/stores/2/inspections/new')
    expect(await screen.findByRole('heading', { level: 1, name: 'Harbor Noodle House' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Back to store' }))
    await user.click(await screen.findByRole('link', { name: 'View all' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/stores/2/inspections')
    expect(await screen.findByRole('heading', { name: 'Inspection history' })).toBeInTheDocument()
    expect(await screen.findByText('No inspections recorded for this store')).toBeInTheDocument()
  })

  it('redirects new-inspection requests without a store selection', async () => {
    const { fetch } = stubApi()
    signInAs('inspector')
    renderApp('/inspections/new')
    expect(await screen.findByRole('alert')).toHaveTextContent('Select a store before starting an inspection.')
    expect(screen.getByTestId('location')).toHaveTextContent('/stores')
    expect(fetch.mock.calls.some(([url]) => new URL(url, 'http://localhost').pathname.includes('inspection'))).toBe(false)
  })

  it('pre-filters inspector tickets when opening a store ticket list', async () => {
    stubApi()
    signInAs('inspector')
    const { user } = renderApp('/stores/1')
    await user.click(await screen.findByRole('link', { name: 'View all tickets' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/tickets')
    expect(await screen.findByRole('searchbox', { name: 'Filter by store' })).toHaveValue('Blue Plate Diner')
  })
})
