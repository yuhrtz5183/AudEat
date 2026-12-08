import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

describe('Main landing page', () => {
  it('renders the main website at / when signed out and lets the user toggle preview roles', async () => {
    stubApi()
    const { user } = renderApp('/')

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
    expect(screen.getByRole('heading', { level: 1, name: /clear inspections/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Inspection & Review Queue' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Store owner view' }))
    expect(screen.getByRole('heading', { name: 'Open Remediation Tickets' })).toBeInTheDocument()
  })

  it('navigates from the landing page to sign in and back home', async () => {
    stubApi()
    const { user } = renderApp('/')

    await user.click(screen.getByRole('link', { name: 'Sign in to AudEat' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/login')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to home' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
  })

  it('preselects the chosen role when entering registration from a role card', async () => {
    stubApi()
    const { user } = renderApp('/')

    await user.click(screen.getByRole('link', { name: 'Register your store' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/register')
    expect(screen.getByRole('radio', { name: /^store owner/i })).toBeChecked()
    expect(screen.getByLabelText('Store name')).toBeInTheDocument()
  })

  it('redirects signed-in inspectors and store owners from / to their workspace', () => {
    stubApi()
    signInAs('inspector')
    const first = renderApp('/')
    expect(screen.getByTestId('location')).toHaveTextContent('/stores')
    first.unmount()

    signInAs('owner')
    renderApp('/')
    expect(screen.getByTestId('location')).toHaveTextContent('/my-store')
  })
})
