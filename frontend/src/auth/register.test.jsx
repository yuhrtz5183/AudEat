import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, requestsTo, stubApi } from '../test/renderApp.jsx'

const ADA = {
  firstName: 'Ada',
  lastName: 'Inspector',
  email: 'ada@example.com',
  password: 'correct-horse',
  role: 'inspector',
}

async function fillSignup(user, { firstName, lastName, email, password, confirm = password, role, storeName, storeAddress }) {
  if (firstName) await user.type(screen.getByLabelText('First name'), firstName)
  if (lastName) await user.type(screen.getByLabelText('Last name'), lastName)
  if (email) await user.type(screen.getByLabelText('Email'), email)
  if (role === 'inspector') await user.click(screen.getByRole('radio', { name: /^inspector/i }))
  if (role === 'owner') await user.click(screen.getByRole('radio', { name: /^store owner/i }))
  if (storeName) await user.type(screen.getByLabelText('Store name'), storeName)
  if (storeAddress) await user.type(screen.getByLabelText('Store address'), storeAddress)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  if (confirm) await user.type(screen.getByLabelText('Confirm password'), confirm)
}

function submit(user) {
  return user.click(screen.getByRole('button', { name: 'Create' }))
}

describe('US 12 Create an account', () => {
  it('AC 12.1: registers an inspector, confirms, and shows the login page', async () => {
    const { fetch } = stubApi()
    const { user } = renderApp('/register')

    await fillSignup(user, ADA)
    await submit(user)

    expect(await screen.findByRole('status')).toHaveTextContent('Account created. Sign in to continue.')
    expect(screen.getByTestId('location')).toHaveTextContent('/login')
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Email')).toHaveValue(ADA.email)
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(requestsTo(fetch, '/api/auth/register')).toEqual([
      {
        firstName: ADA.firstName,
        lastName: ADA.lastName,
        email: ADA.email,
        password: ADA.password,
        role: 'inspector',
        storeName: null,
        storeAddress: null,
      },
    ])
    expect(requestsTo(fetch, '/api/stores')).toHaveLength(0)
  })

  it('AC 12.1: registers a store owner and creates the store they named', async () => {
    const { fetch } = stubApi()
    const { user } = renderApp('/register')

    await fillSignup(user, {
      ...ADA,
      firstName: 'Sam',
      lastName: 'Owner',
      email: 'sam@example.com',
      role: 'owner',
      storeName: 'River Noodle Bar',
      storeAddress: '12 River Rd',
    })
    await submit(user)

    expect(await screen.findByRole('status')).toHaveTextContent('Account created.')
    expect(requestsTo(fetch, '/api/auth/register')[0]).toMatchObject({
      role: 'owner',
      storeName: 'River Noodle Bar',
      storeAddress: '12 River Rd',
    })

    // The account carries the new store: signing in lands on it.
    await user.type(screen.getByLabelText('Password'), ADA.password)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Sam/ })).toBeInTheDocument()
    expect(screen.getByText('River Noodle Bar')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/my-store')
  })

  it('AC 12.2: rejects an email that is already registered', async () => {
    const { backend } = stubApi()
    backend.handle('POST', '/api/auth/register', { ...ADA, email: 'ADA@example.com' })
    const { user } = renderApp('/register')

    await fillSignup(user, ADA)
    await submit(user)

    const email = screen.getByLabelText('Email')
    expect(await screen.findByText('This email is already registered.')).toBeInTheDocument()
    expect(email).toHaveAccessibleDescription('This email is already registered.')
    expect(email).toHaveFocus()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/register')

    await user.type(email, 'm')
    expect(screen.queryByText('This email is already registered.')).not.toBeInTheDocument()
  })

  it('AC 12.3: shows a message next to each missing field and does not submit', async () => {
    const { fetch } = stubApi()
    const { user } = renderApp('/register')

    await submit(user)

    expect(screen.getByLabelText('First name')).toHaveAccessibleDescription('Enter your first name.')
    expect(screen.getByLabelText('Last name')).toHaveAccessibleDescription('Enter your last name.')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter your email.')
    expect(screen.getByRole('group', { name: 'Account type' })).toHaveAccessibleDescription('Choose inspector or store owner.')
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Enter your password.')
    expect(screen.getByLabelText('Confirm password')).toHaveAccessibleDescription('Confirm your password.')
    expect(screen.getByLabelText('First name')).toHaveFocus()
    expect(requestsTo(fetch, '/api/auth/register')).toHaveLength(0)
  })

  it('AC 12.3: rejects a badly formatted email and a password under 8 characters', async () => {
    const { fetch } = stubApi()
    const { user } = renderApp('/register')

    await fillSignup(user, { ...ADA, email: 'ada@example', password: 'seven77' })
    await submit(user)

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter a valid email address.')
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Use at least 8 characters.')
    expect(requestsTo(fetch, '/api/auth/register')).toHaveLength(0)
  })

  it("AC 12.3: requires a store owner to name their store and its address", async () => {
    const { fetch } = stubApi()
    const { user } = renderApp('/register')

    await fillSignup(user, { ...ADA, role: 'owner' })
    await submit(user)

    expect(screen.getByLabelText('Store name')).toHaveAccessibleDescription("Enter your store's name.")
    expect(screen.getByLabelText('Store address')).toHaveAccessibleDescription("Enter your store's address.")
    expect(screen.getByLabelText('Store name')).toHaveFocus()
    expect(requestsTo(fetch, '/api/auth/register')).toHaveLength(0)
  })

  it('AC 12.3: shows field errors returned by the server next to the field', async () => {
    stubApi({
      override: (method, path) =>
        path === '/api/auth/register'
          ? Response.json({ errors: { firstName: 'Use 50 characters or fewer.' } }, { status: 400 })
          : null,
    })
    const { user } = renderApp('/register')

    await fillSignup(user, ADA)
    await submit(user)

    expect(await screen.findByText('Use 50 characters or fewer.')).toBeInTheDocument()
    expect(screen.getByLabelText('First name')).toHaveAccessibleDescription('Use 50 characters or fewer.')
  })

  it('shows a general error when the server fails, keeping the form filled in', async () => {
    stubApi({
      override: (method, path) => (path === '/api/auth/register' ? new Response('', { status: 500 }) : null),
    })
    const { user } = renderApp('/register')

    await fillSignup(user, ADA)
    await submit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.')
    expect(screen.getByLabelText('First name')).toHaveValue(ADA.firstName)
    expect(screen.getByLabelText('Last name')).toHaveValue(ADA.lastName)
    expect(screen.getByTestId('location')).toHaveTextContent('/register')
  })

  it('disables the button while the account is being created', async () => {
    let finish
    stubApi({
      override: (method, path) =>
        path === '/api/auth/register' ? new Promise((resolve) => { finish = resolve }) : null,
    })
    const { user } = renderApp('/register')

    await fillSignup(user, ADA)
    await submit(user)

    const button = screen.getByRole('button', { name: 'Creating account…' })
    expect(button).toBeDisabled()
    finish(Response.json({}, { status: 201 }))
    expect(await screen.findByRole('status')).toBeInTheDocument()
  })

  it('keeps the email but clears passwords when switching to sign in', async () => {
    stubApi()
    const { user } = renderApp('/register')

    await fillSignup(user, { email: ADA.email, password: ADA.password })
    await submit(user)
    await user.click(within(screen.getByRole('group', { name: 'Account' })).getByRole('button', { name: 'Sign in' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/login')
    expect(screen.getByLabelText('Email')).toHaveValue(ADA.email)
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
  })
})
