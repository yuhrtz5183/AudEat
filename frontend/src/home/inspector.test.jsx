import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

const INSPECTOR = {
  name: 'Ada Inspector',
  email: 'ada@example.com',
  role: 'inspector',
}
const SESSION_KEY = 'audeat.session'

function signInInspector() {
  const api = stubApi()
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'inspector-token', user: INSPECTOR }))
  return api
}

describe('inspector store selection (US 14)', () => {
  it('AC 14.1: selecting a store shows its details and inspection options', async () => {
    signInInspector()
    const { user } = renderApp('/stores')

    await user.click(await screen.findByRole('link', { name: /Harbor Noodle House/ }))

    expect(screen.getByTestId('location')).toHaveTextContent('/stores/2')
    expect(screen.getByRole('heading', { name: 'Harbor Noodle House' })).toBeInTheDocument()
    expect(screen.getByText('88 Wharf Ave')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start an inspection' })).toHaveAttribute(
      'href',
      '/stores/2/inspections/new',
    )
    expect(screen.getByRole('link', { name: 'View inspection history' })).toHaveAttribute(
      'href',
      '/stores/2/inspections',
    )
  })

  it('AC 14.2: filters stores by a case-insensitive partial name', async () => {
    signInInspector()
    const { user } = renderApp('/stores')
    await user.type(await screen.findByRole('searchbox', { name: 'Search stores by name' }), 'bAkEr')

    const list = screen.getByRole('list', { name: 'Stores' })
    expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Corner Bakery Co.1500 Grand Blvd',
    ])
  })

  it('AC 14.3: shows the no-match message when search finds no stores', async () => {
    signInInspector()
    const { user } = renderApp('/stores')

    await user.type(
      await screen.findByRole('searchbox', { name: 'Search stores by name' }),
      'no matching store',
    )

    expect(await screen.findByRole('status')).toHaveTextContent('No stores found')
    expect(screen.queryByRole('list', { name: 'Stores' })).not.toBeInTheDocument()
  })

  it('AC 14.1: the store-specific inspection actions retain the selected store', async () => {
    stubApi()
    signInAs('inspector')
    const { user } = renderApp('/stores/2')

    await user.click(await screen.findByRole('link', { name: 'Start an inspection' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/stores/2/inspections/new')
    expect(screen.getByRole('heading', { name: 'New inspection' })).toBeInTheDocument()
    expect(screen.getByText('Harbor Noodle House')).toBeInTheDocument()
    expect(await screen.findByText(/Cold food is held/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit inspection' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to store' }))
    await user.click(screen.getByRole('link', { name: 'View inspection history' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/stores/2/inspections')
    expect(screen.getByRole('heading', { name: 'Inspection History' })).toBeInTheDocument()
    expect(await screen.findByText('No inspections recorded for this store')).toBeInTheDocument()
  })

  it('AC 14.4: opening new inspection without a selected store redirects with a message', async () => {
    const { fetch } = signInInspector()
    renderApp('/inspections/new')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Select a store before starting an inspection.',
    )
    expect(screen.getByTestId('location')).toHaveTextContent('/stores')
    expect(fetch.mock.calls.some(([url]) => new URL(url, 'http://localhost').pathname.includes('inspection'))).toBe(false)
  })

  it('filters stores by address and clears the search', async () => {
    signInInspector()
    const { user } = renderApp('/stores')
    const links = () => within(screen.getByRole('list', { name: 'Stores' })).getAllByRole('link')

    await user.type(await screen.findByRole('searchbox', { name: 'Search stores by name' }), 'wharf')
    expect(links().map((link) => link.textContent)).toEqual(['Harbor Noodle House88 Wharf Ave'])

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(links()).toHaveLength(3)
  })

  it.each([
    ['/stores/1', 'Blue Plate Diner', ['1 overdue', '2 open', '1 awaiting review', '1 follow-up']],
    ['/stores/3', 'Corner Bakery Co.', ['1 open']],
  ])('counts every unresolved ticket on the page of %s', async (path, name, counts) => {
    stubApi()
    signInAs('inspector')
    renderApp(path)

    expect(await screen.findByRole('heading', { name })).toBeInTheDocument()
    const card = (await screen.findByText('Active tickets')).parentElement
    expect(within(card).getAllByRole('link').map((link) => link.textContent)).toEqual(counts)
  })

  it('does not say "No active tickets" when the tickets fail to load', async () => {
    stubApi({
      override: (method, path) => (path === '/api/tickets' ? new Response('', { status: 500 }) : null),
    })
    signInAs('inspector')
    renderApp('/stores/1')

    expect(await screen.findByRole('link', { name: 'Start an inspection' })).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText('No active tickets')).not.toBeInTheDocument()
  })

  it('opens a store remediation tickets view pre-filtered from StoreDetails', async () => {
    stubApi()
    signInAs('inspector')
    const { user } = renderApp('/stores/1')

    await user.click(await screen.findByRole('link', { name: 'View remediation tickets' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/tickets')
    expect(await screen.findByRole('searchbox', { name: 'Filter by store' })).toHaveValue(
      'Blue Plate Diner',
    )
    expect(screen.getByRole('list', { name: 'Tickets awaiting review' })).toBeInTheDocument()
  })
})
