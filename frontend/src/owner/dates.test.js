import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDate, localToday, localTomorrow } from './dates.js'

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
    // The tests run in Central time (vite.config.js), so 11:30 PM is already Dec 8 in UTC.
    vi.setSystemTime(new Date(2026, 11, 7, 23, 30))
    expect(localToday()).toBe('2026-12-07')
    vi.setSystemTime(new Date(2026, 11, 7, 0, 30))
    expect(localToday()).toBe('2026-12-07')
  })
})

describe('localTomorrow', () => {
  afterEach(() => vi.useRealTimers())

  function tomorrowAt(...now) {
    vi.useFakeTimers({ now: new Date(...now) })
    return localTomorrow()
  }

  it("is the day after the user's calendar day, not after the UTC day", () => {
    // 10 PM Central is already Dec 8 in UTC.
    expect(tomorrowAt(2026, 11, 7, 22, 0)).toBe('2026-12-08')
    expect(tomorrowAt(2026, 11, 7, 0, 30)).toBe('2026-12-08')
  })

  it('is the first of the next month on the last day of a month', () => {
    expect(tomorrowAt(2026, 3, 30, 22, 0)).toBe('2026-05-01')
    expect(tomorrowAt(2026, 11, 31, 22, 0)).toBe('2027-01-01')
    expect(tomorrowAt(2027, 1, 28, 22, 0)).toBe('2027-03-01')
    expect(tomorrowAt(2028, 1, 28, 22, 0)).toBe('2028-02-29')
  })

  it('is the next day around a clock change, when 24 hours later can be another day', () => {
    // Central time skips an hour on Mar 8, 2026, and repeats one on Nov 1.
    expect(tomorrowAt(2026, 2, 7, 23, 30)).toBe('2026-03-08')
    expect(tomorrowAt(2026, 2, 7, 2, 30)).toBe('2026-03-08')
    expect(tomorrowAt(2026, 9, 31, 23, 30)).toBe('2026-11-01')
    expect(tomorrowAt(2026, 10, 1, 0, 30)).toBe('2026-11-02')
  })
})
