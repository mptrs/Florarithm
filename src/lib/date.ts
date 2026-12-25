/** Dates. One locale for the whole app, so a date never renders two ways. */

const LOCALE = 'en-GB'

const dayMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
const dayMonthYear = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const longMonth = new Intl.DateTimeFormat(LOCALE, { month: 'long' })
const longDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const MS_PER_DAY = 86_400_000

export function nowISO(): string {
  return new Date().toISOString()
}

/** `2026-09-05`, for date inputs. */
export function todayInputValue(): string {
  return isoToInputValue(nowISO())
}

export function isoToInputValue(iso: string): string {
  const date = new Date(iso)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** A `yyyy-mm-dd` input value back to an ISO timestamp at local midday, so a
 *  timezone shift can never move it onto the day before. */
export function inputValueToISO(value: string): string | null {
  if (!value) return null
  const date = new Date(`${value}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Whole days between two moments, counted by calendar day rather than by
 *  elapsed hours: watering last night and looking this morning is 1 day, not 0. */
export function daysBetween(from: string | Date, to: string | Date = new Date()): number {
  const a = startOfDay(from)
  const b = startOfDay(to)
  return Math.round((b - a) / MS_PER_DAY)
}

export function daysSince(iso: string): number {
  return daysBetween(iso)
}

/**
 * The ISO-8601 week number — the one printed on a sachet of predatory mites,
 * and the one a Dutch shop means when it says "week 34".
 *
 * Thursday is what decides which year a week belongs to, so the date is moved
 * to the Thursday of its own week before counting: that is the whole of the
 * rule, and it is why 1 January is sometimes week 52 of the year before.
 */
export function isoWeek(value: string | Date = new Date()): number {
  const date = new Date(value)
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  // getDay() is 0 on Sunday; ISO counts Sunday as the 7th day of the week.
  thursday.setDate(thursday.getDate() + 4 - (thursday.getDay() || 7))
  const firstOfYear = new Date(thursday.getFullYear(), 0, 1)
  return Math.ceil(((thursday.getTime() - firstOfYear.getTime()) / MS_PER_DAY + 1) / 7)
}

function startOfDay(value: string | Date): number {
  const date = new Date(value)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** `August 2026` — the heading over a month of history. */
const monthYear = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' })

export function formatMonthYear(iso: string): string {
  return monthYear.format(new Date(iso))
}

const dayLongMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' })

/** `2 Sep` — for history rows, where the year is obvious from context. */
export function formatDayMonth(iso: string): string {
  return dayMonth.format(new Date(iso))
}

/** `14 August`, and the year once it is not this one: since when you have been
 *  wanting something. */
export function formatDayLongMonth(iso: string): string {
  const date = new Date(iso)
  return date.getFullYear() === new Date().getFullYear() ? dayLongMonth.format(date) : longDate.format(date)
}

/** `02 SEP 2026` — the date as it is stamped on a packet: always day, month
 *  and year, so every one is as wide as the next. The month is cut here rather
 *  than asked for short, because in English that is `Sept` for one of them. */
export function formatStamp(iso: string): string {
  const date = new Date(iso)
  const month = longMonth.format(date).slice(0, 3).toUpperCase()
  return `${String(date.getDate()).padStart(2, '0')} ${month} ${date.getFullYear()}`
}

/** `Mon 14 Sep` — a day close enough that its weekday is the useful part:
 *  the day to order by, the day something runs out. */
const weekdayDayMonth = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

export function formatWeekdayDayMonth(value: string | Date): string {
  return weekdayDayMonth.format(new Date(value))
}

/** Local midnight `days` calendar days after `value` — calendar days, not
 *  multiples of 24 hours, so a clock change in between cannot move it. */
export function addDays(value: string | Date, days: number): Date {
  const date = new Date(value)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** `2 Sep 2026` — for facts, where it is not. */
export function formatDate(iso: string): string {
  return dayMonthYear.format(new Date(iso))
}

/** `5 September 2026` — a date that is the heading of what it is about. */
export function formatLongDate(iso: string): string {
  return longDate.format(new Date(iso))
}

/** `Friday 5 September 2026` — the desktop header. */
export function formatFullDate(date: Date = new Date()): string {
  return fullDate.format(date)
}

export function yearOf(iso: string): number {
  return new Date(iso).getFullYear()
}

/** `just now` / `4 minutes ago` / `2 hours ago`, falling back to the plain
 *  date once it's not today — for the sync pill, where the whole point is
 *  that it's usually a moment ago. */
export function formatRelative(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 45) return 'just now'
  if (seconds < 90) return 'a minute ago'

  const minutes = Math.round(seconds / 60)
  if (minutes < 45) return `${minutes} minutes ago`

  const hours = Math.round(minutes / 60)
  if (hours < 20) return `${hours} hour${hours === 1 ? '' : 's'} ago`

  return formatDate(iso)
}
