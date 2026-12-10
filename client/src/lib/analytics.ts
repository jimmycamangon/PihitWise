import type { Expense, ExpenseCategory } from './expenses'
import { sumCost, today } from './expenses'
import type { Reminder } from '../types/reminders'

export interface Reading { date: string; odometer: number }

const DAY_MS = 86_400_000
const dayNumber = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d) / DAY_MS
}

/** Adds `days` to today and returns `YYYY-MM-DD`. */
export function daysFromToday(days: number) {
    return new Date((dayNumber(today()) + days) * DAY_MS).toISOString().slice(0, 10)
}

/**
 * How far the bike goes on average, from the odometer readings on fill-ups and services.
 * Needs at least a week between the first and last reading to be meaningful.
 */
export function ridingPace(readings: Reading[]) {
    if (readings.length < 2) return null
    const sorted = [...readings].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer)
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const days = dayNumber(last.date) - dayNumber(first.date)
    const kmRidden = Math.max(...readings.map((r) => r.odometer)) - Math.min(...readings.map((r) => r.odometer))
    if (days < 7 || kmRidden <= 0) return null
    return { kmRidden, days, kmPerDay: kmRidden / days }
}

/** The open km-based reminder that comes up first, with a guessed date from the riding pace. */
export function nextByKm(reminders: Reminder[], kmPerDay: number | null) {
    const next = reminders
        .filter((r) => !r.isDone && r.kmLeft !== null)
        .sort((a, b) => a.kmLeft! - b.kmLeft!)[0]
    if (!next) return null
    const daysAway = kmPerDay && next.kmLeft! > 0 ? Math.round(next.kmLeft! / kmPerDay) : null
    return { reminder: next, daysAway, date: daysAway !== null ? daysFromToday(daysAway) : null }
}

/** Years that have any expense, newest first. Always includes this year. */
export function yearsOf(expenses: Expense[]) {
    const years = new Set(expenses.map((e) => e.date.slice(0, 4)))
    years.add(today().slice(0, 4))
    return [...years].sort().reverse()
}

export type CategoryTotals = Record<ExpenseCategory, number> & { total: number }

export function totalsByCategory(expenses: Expense[]): CategoryTotals {
    const of = (c: ExpenseCategory) => sumCost(expenses.filter((e) => e.category === c))
    return { Fuel: of('Fuel'), Maintenance: of('Maintenance'), Other: of('Other'), total: sumCost(expenses) }
}

/** Spend per month of a year, January first, as `YYYY-MM` keys. */
export function monthlyTotals(expenses: Expense[], year: string) {
    return Array.from({ length: 12 }, (_, i) => {
        const month = `${year}-${String(i + 1).padStart(2, '0')}`
        return { month, total: sumCost(expenses.filter((e) => e.date.startsWith(month))) }
    })
}

// ── Maintenance costs ──────────────────────────────────────────────────────

interface ServiceLike { date: string; odometer: number; type: string; cost: number }

/** Same service typed differently ("Oil change", "oil change ") counts as one. */
const serviceKey = (type: string) => type.trim().toLowerCase().replace(/\s+/g, ' ')

export interface ServiceCost {
    name: string        // the spelling the rider used most
    count: number
    total: number
    average: number
    share: number       // 0–100, of all maintenance spend in the list
}

/** Services ranked by how much they cost in total, most expensive first. */
export function rankServices(services: ServiceLike[]): ServiceCost[] {
    const groups = new Map<string, { names: Map<string, number>; count: number; total: number }>()
    for (const s of services) {
        const key = serviceKey(s.type)
        if (!key) continue
        const group = groups.get(key) ?? { names: new Map(), count: 0, total: 0 }
        const label = s.type.trim()
        group.names.set(label, (group.names.get(label) ?? 0) + 1)
        group.count++
        group.total += s.cost
        groups.set(key, group)
    }
    const grand = [...groups.values()].reduce((sum, g) => sum + g.total, 0)
    return [...groups.values()]
        .map((g) => ({
            name: [...g.names.entries()].sort((a, b) => b[1] - a[1])[0][0],
            count: g.count,
            total: g.total,
            average: g.total / g.count,
            share: grand > 0 ? (g.total / grand) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total || b.count - a.count)
}

export interface RecurringService {
    name: string
    count: number
    averageCost: number
    everyKm: number | null      // average km between two of them
    everyDays: number | null    // average days between two of them
}

/** Services done 2+ times: how often they come back and what they usually cost. */
export function recurringServices(services: ServiceLike[]): RecurringService[] {
    const groups = new Map<string, ServiceLike[]>()
    for (const s of services) {
        const key = serviceKey(s.type)
        if (key) groups.set(key, [...(groups.get(key) ?? []), s])
    }
    const result: RecurringService[] = []
    for (const list of groups.values()) {
        if (list.length < 2) continue
        const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer)
        const kmGaps: number[] = []
        const dayGaps: number[] = []
        for (let i = 1; i < sorted.length; i++) {
            const km = sorted[i].odometer - sorted[i - 1].odometer
            if (km > 0) kmGaps.push(km)
            const days = dayNumber(sorted[i].date) - dayNumber(sorted[i - 1].date)
            if (days > 0) dayGaps.push(days)
        }
        const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
        result.push({
            name: rankServices(list)[0].name,
            count: list.length,
            averageCost: list.reduce((sum, s) => sum + s.cost, 0) / list.length,
            everyKm: avg(kmGaps),
            everyDays: avg(dayGaps),
        })
    }
    return result.sort((a, b) => b.count - a.count || b.averageCost - a.averageCost)
}

/** Percent change from `before` to `now` (null when there's nothing to compare against). */
export function percentChange(now: number, before: number): number | null {
    if (before <= 0) return null
    return Math.round(((now - before) / before) * 100)
}
