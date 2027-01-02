import NepaliDate from 'nepali-date-converter'
import { addDays, MONTHS, np, toNepali, type Period } from '@/lib/staff-types'

const two = (value: number) => String(value).padStart(2, '0')
function firstDay(year: number, month: number) {
  const date = new NepaliDate(year, month, 1).toJsDate()
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

export function periodOf(day: string): Period {
  const { year, month } = toNepali(day)
  const start = firstDay(year, month)
  return { key: start, name: `${MONTHS[month]} ${np(year)}`, start, end: addDays(month === 11 ? firstDay(year + 1, 0) : firstDay(year, month + 1), -1) }
}

/** This month and the ones before it, the newest first. */
export function recentPeriods(today: string, count = 2) {
  const list: Period[] = []
  for (let day = today; list.length < count;) { const period = periodOf(day); list.push(period); day = addDays(period.start, -1) }
  return list
}

/** What the staff pages keep and show: last month, this month and next month. Older records are deleted. */
export function staffMonths(today: string) {
  const now = periodOf(today)
  return { start: periodOf(addDays(now.start, -1)).start, end: periodOf(addDays(now.end, 1)).end }
}

export const nepaliLabel = (day: string) => { const { year, month, date } = toNepali(day); return np(`${date} ${MONTHS[month]} ${year}`) }
