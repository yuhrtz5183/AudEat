import { describe, expect, it } from 'vitest'
import { validateAuth } from './validate.js'

const SIGNUP = {
  firstName: 'Ada',
  lastName: 'Inspector',
  email: 'ada@example.com',
  password: 'correct-horse',
  confirm: 'correct-horse',
  role: 'inspector',
  storeName: '',
  storeAddress: '',
}

describe('validateAuth (AC 12.3)', () => {
  it('accepts a complete inspector registration', () => {
    expect(validateAuth('signup', SIGNUP)).toEqual({})
  })

  it('accepts a store owner who named a store', () => {
    expect(
      validateAuth('signup', {
        ...SIGNUP,
        role: 'owner',
        storeName: 'River Noodle Bar',
        storeAddress: '12 River Rd',
      }),
    ).toEqual({})
  })

  it('flags every missing field', () => {
    const empty = {
      firstName: ' ',
      lastName: ' ',
      email: '',
      password: '',
      confirm: '',
      role: '',
      storeName: '',
      storeAddress: '',
    }
    expect(validateAuth('signup', empty)).toEqual({
      firstName: 'Enter your first name.',
      lastName: 'Enter your last name.',
      email: 'Enter your email.',
      password: 'Enter your password.',
      confirm: 'Confirm your password.',
      role: 'Choose inspector or store owner.',
    })
  })

  it('rejects a badly formatted email', () => {
    expect(validateAuth('signup', { ...SIGNUP, email: 'ada@example' }).email).toBe('Enter a valid email address.')
  })

  it('rejects a first or last name longer than 50 characters', () => {
    expect(validateAuth('signup', { ...SIGNUP, firstName: 'A'.repeat(51) }).firstName).toBe(
      'Use 50 characters or fewer.',
    )
    expect(validateAuth('signup', { ...SIGNUP, lastName: 'B'.repeat(51) }).lastName).toBe(
      'Use 50 characters or fewer.',
    )
  })

  it('rejects a password under 8 characters and accepts exactly 8', () => {
    const short = { ...SIGNUP, password: 'seven77', confirm: 'seven77' }
    const exact = { ...SIGNUP, password: 'eight888', confirm: 'eight888' }
    expect(validateAuth('signup', short).password).toBe('Use at least 8 characters.')
    expect(validateAuth('signup', exact).password).toBeUndefined()
  })

  it("requires a store owner to name their store and its address", () => {
    expect(validateAuth('signup', { ...SIGNUP, role: 'owner' })).toMatchObject({
      storeName: "Enter your store's name.",
      storeAddress: "Enter your store's address.",
    })
    expect(
      validateAuth('signup', {
        ...SIGNUP,
        role: 'owner',
        storeName: 'n'.repeat(121),
        storeAddress: 'a'.repeat(201),
      }),
    ).toMatchObject({
      storeName: 'Use 120 characters or fewer.',
      storeAddress: 'Use 200 characters or fewer.',
    })
  })

  it('rejects mismatched passwords', () => {
    expect(validateAuth('signup', { ...SIGNUP, confirm: 'different!' }).confirm).toBe('Passwords do not match.')
  })
})

describe('validateAuth for sign in', () => {
  it('only requires an email and password, without the length rule', () => {
    expect(validateAuth('signin', { email: 'ada@example.com', password: 'short' })).toEqual({})
    expect(validateAuth('signin', { email: '', password: '' })).toEqual({
      email: 'Enter your email.',
      password: 'Enter your password.',
    })
  })
})
