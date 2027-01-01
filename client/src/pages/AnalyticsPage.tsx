import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { BarChart, Card, DataTable, FormMessage, PageHeader, Stat } from '../components/ui'
import { getOtherExpenses } from '../api/expenses'
import { getFuelLogs } from '../api/fuelLogs'
import { getReminders } from '../api/reminders'
import { getServiceLogs } from '../api/serviceLogs'
import { useBike } from '../hooks/useBike'
import { useT } from '../lib/i18n'
import { useVehicleData } from '../hooks/useVehicleData'
import { toExpenses, today, withUnknown } from '../lib/expenses'
import type { ExpenseCategory } from '../lib/expenses'
import { monthlyTotals, nextByKm, percentChange, rankServices, recurringServices, ridingPace, totalsByCategory, yearsOf } from '../lib/analytics'
import { formatDate, km, peso } from '../lib/format'

const CATEGORIES: ExpenseCategory[] = ['Fuel', 'Maintenance', 'Other']

const loadAnalytics = async (vehicleId: string) => {
    const [fuel, services, other, reminders] = await Promise.all([
        getFuelLogs(vehicleId), getServiceLogs(vehicleId), getOtherExpenses(vehicleId), getReminders(vehicleId),
    ])
    return {
        expenses: toExpenses(fuel, services, other),
        readings: [...fuel, ...services].map((l) => ({ date: l.date, odometer: l.odometer })),
        reminders,
        services,
    }
}

export default function AnalyticsPage() {
    const t = useT()
    const { vehicle, vehiclesLoading } = useBike()
    const { data, loading, error } = useVehicleData(vehicle?.id, loadAnalytics)
    const [year, setYear] = useState(today().slice(0, 4))

    if (!vehicle) {
        return (
            <>
                <PageHeader title={t('an.title')} subtitle={t('an.subtitle')} />
                {vehiclesLoading
                    ? <div className="h-40 bg-surface border border-line rounded-xl animate-pulse" />
                    : <p className="text-xs text-muted">
                        {t('an.noBike1')} <Link to="/garage" className="text-accent">{t('nav.garage')}</Link> {t('an.noBike2')}
                    </p>}
            </>
        )
    }

    const expenses = data?.expenses ?? []
    const pace = ridingPace(data?.readings ?? [])
    const allTime = totalsByCategory(expenses)
    const costPerKm = pace ? allTime.total / pace.kmRidden : null
    const next = nextByKm(data?.reminders ?? [], pace?.kmPerDay ?? null)

    const years = yearsOf(expenses)
    const yearExpenses = expenses.filter((e) => e.date.startsWith(year))
    const yearTotals = totalsByCategory(yearExpenses)
    const months = monthlyTotals(expenses, year)
    const yearRows = years.map((y) => ({ id: y, year: y, ...totalsByCategory(expenses.filter((e) => e.date.startsWith(y))) }))

    // Maintenance costs: what cost the most this year, this year vs last, and what keeps coming back (all time).
    const services = data?.services ?? []
    const ranking = rankServices(services.filter((s) => s.date.startsWith(year))).slice(0, 6)
    const prevYear = String(Number(year) - 1)
    const prevTotals = totalsByCategory(expenses.filter((e) => e.date.startsWith(prevYear)))
    const recurring = recurringServices(services).slice(0, 6)

    const show = (value: string) => (loading ? '…' : value)
    const nextValue = !next ? '—'
        : next.reminder.kmLeft! <= 0 ? t('an.dueNow')
            : next.date ? formatDate(next.date) : t('left.kmLeft', { km: km(next.reminder.kmLeft!) })
    const nextSub = !next ? t('an.setKm')
        : next.daysAway !== null && next.reminder.kmLeft! > 0
            ? (next.daysAway === 1 ? t('an.inAboutDay', { title: next.reminder.title }) : t('an.inAboutDays', { title: next.reminder.title, days: next.daysAway }))
            : next.reminder.title

    return (
        <>
            <PageHeader title={t('an.title')} subtitle={t('an.subtitleBike', { bike: vehicle.name })} />
            <FormMessage text={error} />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                <Stat label={t('an.costPerKm')} value={show(costPerKm !== null ? `₱${costPerKm.toFixed(2)}` : '—')}
                    sub={withUnknown(t('an.costPerKmSub'), expenses)} tone="accent" />
                <Stat label={t('an.pace')} value={show(pace ? `${Math.round(pace.kmPerDay * 30).toLocaleString('en-PH')} km` : '—')}
                    sub={pace ? t('an.paceSub') : t('an.paceNeeds')} />
                <Stat label={t('an.kmLogged')} value={show(pace ? km(pace.kmRidden) : '—')}
                    sub={pace ? t('an.over', { days: pace.days }) : t('an.kmFrom')} />
                <Stat label={t('an.next')} value={show(nextValue)} sub={nextSub}
                    tone={next && next.reminder.kmLeft! <= 0 ? 'warn' : 'ink'} />
            </div>

            <div className="flex items-center gap-2 mb-3">
                <label htmlFor="analytics-year" className="text-[11px] font-medium text-muted">{t('an.year')}</label>
                <select id="analytics-year" value={year} onChange={(e) => setYear(e.target.value)}
                    className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-ink outline-none
                         focus:border-accent cursor-pointer">
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 mb-3">
                <Card title={t('an.perMonth', { year })} className="lg:col-span-3">
                    {loading
                        ? <div className="h-36 bg-raised rounded animate-pulse" />
                        : yearTotals.total === 0
                            ? <p className="text-xs text-faint py-6 text-center">{t('an.nothingSpent', { year })}</p>
                            : <BarChart zeroBase bars={months.map((m, i) => ({
                                label: t('an.months').split(',')[i], value: m.total, display: m.total > 0 ? peso(m.total) : '',
                            }))} />}
                </Card>

                <Card title={t('an.breakdown', { year })} className="lg:col-span-2">
                    <div className="flex flex-col gap-3">
                        {CATEGORIES.map((c) => {
                            const share = yearTotals.total > 0 ? (yearTotals[c] / yearTotals.total) * 100 : 0
                            return (
                                <div key={c}>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-ink">{t(`category.${c}`)}</span>
                                        <span className="font-mono text-muted">{show(`${peso(yearTotals[c])} · ${Math.round(share)}%`)}</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-raised overflow-hidden">
                                        <div className="h-full bg-accent rounded-full" style={{ width: `${share}%` }} />
                                    </div>
                                </div>
                            )
                        })}
                        <div className="flex justify-between text-xs pt-2 border-t border-line">
                            <span className="font-medium text-ink">{t('an.total')}</span>
                            <span className="font-mono text-ink">{show(peso(yearTotals.total))}</span>
                        </div>
                    </div>
                </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
                {/* Most expensive maintenance this year */}
                <Card title={t('cost.topTitle', { year })}>
                    {loading ? <div className="h-32 bg-raised rounded animate-pulse" />
                        : ranking.length === 0 ? <p className="text-xs text-faint py-6 text-center">{t('cost.topNone', { year })}</p>
                            : (
                                <ol className="flex flex-col gap-3">
                                    {ranking.map((s, i) => (
                                        <li key={s.name}>
                                            <div className="flex items-baseline justify-between gap-3 text-xs mb-1">
                                                <span className="min-w-0 truncate text-ink">
                                                    <span className="font-mono text-faint mr-1.5">{i + 1}</span>
                                                    <span className="font-medium">{s.name}</span>
                                                    <span className="text-faint"> · {t('cost.times', { count: s.count })}</span>
                                                </span>
                                                <span className="font-mono text-ink whitespace-nowrap">{peso(s.total)}</span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-raised overflow-hidden">
                                                <div className={`h-full rounded-full ${i === 0 ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${s.share}%` }} />
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            )}
                </Card>

                {/* This year vs last year */}
                <Card title={t('cost.vsTitle', { year, prev: prevYear })}>
                    {loading ? <div className="h-32 bg-raised rounded animate-pulse" />
                        : prevTotals.total === 0 ? <p className="text-xs text-faint py-6 text-center">{t('cost.vsNone', { prev: prevYear })}</p>
                            : (
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="font-mono text-[9px] uppercase tracking-[.14em] text-faint text-right">
                                            <th className="text-left font-normal pb-2" />
                                            <th className="font-normal pb-2">{prevYear}</th>
                                            <th className="font-normal pb-2">{year}</th>
                                            <th className="font-normal pb-2" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {([...CATEGORIES, 'total'] as const).map((c) => {
                                            const now = c === 'total' ? yearTotals.total : yearTotals[c]
                                            const before = c === 'total' ? prevTotals.total : prevTotals[c]
                                            const change = percentChange(now, before)
                                            return (
                                                <tr key={c} className={`border-t border-line ${c === 'total' ? 'font-medium' : ''}`}>
                                                    <td className="py-2 text-ink">{c === 'total' ? t('an.total') : t(`category.${c}`)}</td>
                                                    <td className="py-2 text-right font-mono text-muted">{peso(before)}</td>
                                                    <td className="py-2 text-right font-mono text-ink">{peso(now)}</td>
                                                    <td className="py-2 pl-2 text-right font-mono whitespace-nowrap">
                                                        {change === null ? <span className="text-faint">—</span>
                                                            : <span className={change > 0 ? 'text-warn' : 'text-ok'}>{change > 0 ? '▲' : change < 0 ? '▼' : ''} {Math.abs(change)}%</span>}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            )}
                </Card>
            </div>

            {/* Services that keep coming back (all time) */}
            <Card title={t('cost.recurringTitle')} className="mb-3">
                {loading ? <div className="h-24 bg-raised rounded animate-pulse" />
                    : recurring.length === 0 ? <p className="text-xs text-faint py-6 text-center">{t('cost.recurringNone')}</p>
                        : (
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {recurring.map((r) => (
                                    <li key={r.name} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-raised">
                                        <div className="min-w-0">
                                            <div className="text-xs font-medium text-ink truncate">{r.name}</div>
                                            <div className="text-[11px] text-muted mt-0.5">
                                                {[
                                                    r.everyKm !== null ? t('cost.everyKm', { km: km(r.everyKm) }) : null,
                                                    r.everyDays !== null ? t('cost.everyDays', { days: r.everyDays }) : null,
                                                ].filter(Boolean).join(' · ') || t('cost.times', { count: r.count })}
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <div className="font-mono text-xs text-ink">~{peso(r.averageCost)}</div>
                                            <div className="text-[10px] text-faint">{t('cost.perTime', { count: r.count })}</div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
            </Card>

            <Card title={t('an.byYear')} action={<Icon name="chart" size={14} className="text-faint" />}>
                <DataTable
                    rows={loading ? [] : yearRows}
                    empty={loading ? t('an.loading') : t('an.noSpending')}
                    columns={[
                        { head: t('an.year'), cell: (r) => r.year, mono: true },
                        { head: t('category.Fuel'), cell: (r) => peso(r.Fuel), align: 'right', mono: true },
                        { head: t('category.Maintenance'), cell: (r) => peso(r.Maintenance), align: 'right', mono: true },
                        { head: t('category.Other'), cell: (r) => peso(r.Other), align: 'right', mono: true },
                        { head: t('an.total'), cell: (r) => peso(r.total), align: 'right', mono: true },
                    ]}
                />
            </Card>
        </>
    )
}
