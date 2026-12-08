import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDate, localToday } from './dates.js'

describe('formatDate', () => {
  it('shows the calendar date the API sent', () => {
    expect(formatDate('2026-11-04')).toBe('Nov 4, 2026')
    expect(formatDate('2027-01-01')).toBe('Jan 1, 2027')
    expect(formatDate('2026-12-31')).toBe('Dec 31, 2026')
  })
})

describe('localToday', () => {
  afterEach(() => vi.useRealTimers())

  it("is the user's calendar day at both ends of the day, not the UTC day", () => {
    vi.useFakeTimers()
    // Local times, so one of them falls on another UTC day in any time zone but UTC.
    vi.setSystemTime(new Date(2026, 11, 7, 23, 30))
    expect(localToday()).toBe('2026-12-07')
    vi.setSystemTime(new Date(2026, 11, 7, 0, 30))
    expect(localToday()).toBe('2026-12-07')
  })
})
