import { request } from './client.js'

/*
 * Contract expected from the Spring Boot API (role is 'inspector' or 'owner'):
 *
 *   POST /api/auth/register  { firstName, lastName, email, password, role, storeName?, storeAddress? }
 *     201 { id, firstName, lastName, name, email, role, storeId, storeName }
 *     A store owner also sends storeName and storeAddress; that creates their store.
 *     400 { errors: { [field]: message } } for invalid fields
 *     409 when the email is already registered
 *
 *   POST /api/auth/login  { email, password }
 *     200 { token, user: { id, firstName, lastName, name, email, role, storeId, storeName } }
 *     401 for a wrong password or an unregistered email (same response for both)
 *
 *   GET /api/stores  (public)
 *     200 [{ id, name, address }]
 */

/** Creates an account from the registration form values. */
export function register(values) {
  return request('/api/auth/register', {
    method: 'POST',
    body: {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim(),
      password: values.password,
      role: values.role,
      storeName: values.role === 'owner' ? values.storeName.trim() : null,
      storeAddress: values.role === 'owner' ? values.storeAddress.trim() : null,
    },
  })
}

/** Exchanges credentials for a session: { token, user }. */
export function login({ email, password }) {
  return request('/api/auth/login', {
    method: 'POST',
    body: { email: email.trim(), password },
  })
}

/** Lists every store. */
export function fetchStores() {
  return request('/api/stores')
}
