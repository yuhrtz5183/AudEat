import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, requestsTo, signInAs, stubApi } from '../test/renderApp.jsx'

describe('a store owner sees their store dashboard (US 15)', () => {
  it('shows the personalized greeting and the signed-in owner’s store data', async () => {
    stubApi()
    signInAs('owner')
    renderApp('/my-store')

    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Bea/ })).toBeInTheDocument()
    expect(screen.getByText('Blue Plate Diner')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Open tickets/ })).getByText('5')).toBeInTheDocument()
    expect(screen.getByText('Open tickets')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Action required' })).not.toBeInTheDocument()
  })

  it('links overview cards and next-step tickets to owner pages', async () => {
    stubApi()
    signInAs('owner')
    renderApp('/my-store')
    const page = within(await screen.findByRole('region', { name: 'Store overview' }))

    expect(page.getByRole('link', { name: /View report/ })).toHaveAttribute('href', '/my-store/inspections/3')
    expect(page.getByRole('link', { name: 'View all tickets' })).toHaveAttribute('href', '/my-store/tickets')
    expect(page.getAllByRole('link', { name: /Submit evidence/ })[0]).toHaveAttribute('href', expect.stringContaining('/my-store/tickets/'))
  })

  it('shows only the current owner’s store and tickets', async () => {
    stubApi()
    signInAs('otherOwner')
    renderApp('/my-store')

    expect(await screen.findByText('Corner Bakery Co.')).toBeInTheDocument()
    expect(screen.queryByText('Blue Plate Diner')).not.toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Open tickets/ })).getByText('1')).toBeInTheDocument()
  })

  it('keeps the store name visible while the store request loads', async () => {
    let finish
    stubApi({ override: (method, path) => path === '/api/my-store' ? new Promise((resolve) => { finish = resolve }) : null })
    signInAs('owner')
    renderApp('/my-store')
    expect(screen.getByText('Loading your store…')).toBeInTheDocument()
    finish(Response.json({ id: 1, name: 'Blue Plate Diner', address: '412 Main St', openTicketCount: 5, rejectedCount: 1 }))
    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Bea/ })).toBeInTheDocument()
  })

  it('offers a retry when the store request fails', async () => {
    let failures = 1
    const { fetch } = stubApi({ override: (method, path) => path === '/api/my-store' ? failures-- > 0 ? new Response('', { status: 503 }) : null : null })
    signInAs('owner')
    const { user } = renderApp('/my-store')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Bea/ })).toBeInTheDocument()
    expect(requestsTo(fetch, '/api/my-store')).toHaveLength(2)
  })
})
