// In-memory stand-in for the Spring Boot API, following the contract in src/api/ and
// DESIGN §4. Development and tests only; never bundled into the app.

import { localToday } from '../src/owner/dates.js'
import { HttpError, createTables, findById, publicUser } from './data.js'
import { inspectorRoutes } from './routes/inspector.js'
import { ownerRoutes } from './routes/owner.js'
import { sharedRoutes } from './routes/shared.js'
import { MOCK_TOKENS, MOCK_USERS, SEED_STORES, seedDatabase } from './seed.js'

export { SEED_STORES }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ROLES = ['inspector', 'owner']
const ROUTES = [...sharedRoutes, ...ownerRoutes, ...inspectorRoutes]

/** `today` ('YYYY-MM-DD') pins the date the seed and the derived values are relative to. */
export function createMockBackend({ stores = SEED_STORES, today } = {}) {
  const db = createTables(stores.map((store) => ({ ...store })))
  seedDatabase(db, today ?? localToday())
  const sessions = new Map(Object.entries(MOCK_TOKENS).map(([key, token]) => [token, MOCK_USERS[key].id]))

  function findUser(email) {
    return db.users.find((user) => user.email.toLowerCase() === String(email ?? '').toLowerCase())
  }

  function register(body) {
    const errors = {}
    const storeName = typeof body.storeName === 'string' ? body.storeName.trim() : ''
    const storeAddress = typeof body.storeAddress === 'string' ? body.storeAddress.trim() : ''
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : ''
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : ''
    if (!firstName) errors.firstName = 'Enter your first name.'
    else if (firstName.length > 50) errors.firstName = 'Use 50 characters or fewer.'
    if (!lastName) errors.lastName = 'Enter your last name.'
    else if (lastName.length > 50) errors.lastName = 'Use 50 characters or fewer.'
    if (!EMAIL.test(body.email ?? '')) errors.email = 'Email is invalid.'
    if ((body.password ?? '').length < 8) errors.password = 'Password must be at least 8 characters.'
    if (!ROLES.includes(body.role)) errors.role = 'Role is required.'
    if (body.role === 'owner') {
      if (!storeName) errors.storeName = "Enter your store's name."
      else if (storeName.length > 120) errors.storeName = 'Use 120 characters or fewer.'
      if (!storeAddress) errors.storeAddress = "Enter your store's address."
      else if (storeAddress.length > 200) errors.storeAddress = 'Use 200 characters or fewer.'
    }
    if (Object.keys(errors).length > 0) return { status: 400, body: { errors } }

    if (findUser(body.email)) return { status: 409, body: { message: 'Email is already registered.' } }

    const store = body.role === 'owner' ? db.insert('stores', { name: storeName, address: storeAddress }) : null
    const user = db.insert('users', {
      firstName,
      lastName,
      name: `${firstName} ${lastName}`,
      email: body.email,
      role: body.role,
      storeId: store?.id ?? null,
      storeName: store?.name ?? null,
      password: body.password,
    })
    return { status: 201, body: publicUser(user) }
  }

  function login(body) {
    const user = findUser(body.email)
    if (!user || user.password !== body.password) {
      return { status: 401, body: { message: 'Invalid email or password.' } }
    }
    const token = crypto.randomUUID()
    sessions.set(token, user.id)
    return { status: 200, body: { token, user: publicUser(user) } }
  }

  function sessionUser(authorization) {
    const token = /^Bearer (.+)$/.exec(authorization ?? '')?.[1]
    return token === undefined ? undefined : findById(db.users, sessions.get(token))
  }

  return {
    db,
    // Synchronous on purpose: StrictMode's double effects then see each other's writes.
    handle(method, url, body = {}, { authorization } = {}) {
      const { pathname, searchParams } = new URL(url, 'http://mock')
      if (method === 'GET' && pathname === '/api/stores') {
        return { status: 200, body: db.stores.toSorted((a, b) => a.name.localeCompare(b.name)) }
      }
      if (method === 'POST' && pathname === '/api/auth/register') return register(body)
      if (method === 'POST' && pathname === '/api/auth/login') return login(body)

      const route = ROUTES.find((item) => item.method === method && item.pattern.test(pathname))
      if (!route) return { status: 404, body: { message: 'Not found.' } }
      const user = sessionUser(authorization)
      if (!user) return { status: 401, body: { message: 'Authentication required.' } }
      if (route.role !== 'any' && route.role !== user.role) {
        return { status: 403, body: { message: 'You are not authorized to view this page.' } }
      }

      const ctx = { db, user, today: today ?? localToday() }
      try {
        return route.handler(ctx, route.pattern.exec(pathname).groups ?? {}, body, searchParams)
      } catch (error) {
        if (error instanceof HttpError) return { status: error.status, body: error.body }
        throw error
      }
    },
  }
}
