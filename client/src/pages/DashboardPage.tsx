import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import type { IconName } from '../components/Icon'
import { Badge, BarChart, Card, FormMessage, Label, PageHeader, Stat } from '../components/ui'
import { getOtherExpenses } from '../api/expenses'
import { getFuelEconomy, getFuelLogs } from '../api/fuelLogs'
import { getReminders } from '../api/reminders'
import { getServiceLogs } from '../api/serviceLogs'
import { useBike } from '../hooks/useBike'
import SetupChecklist from '../components/SetupChecklist'
import { useSetupSteps } from '../hooks/useSetupSteps'
import { hideChecklist, useOnboarding } from '../lib/onboarding'
import { useT } from '../lib/i18n'
import { useVehicleData } from '../hooks/useVehicleData'
import { costText, monthOf, sumCost, toExpenses, today, withUnknown } from '../lib/expenses'
import type { ExpenseCategory } from '../lib/expenses'
import { formatDate, km, peso } from '../lib/format'
import { dueReminders, leftText, statusLabel, statusTone } from '../lib/reminders'

const categoryIcon: Record<ExpenseCategory, IconName> = { Fuel: 'fuel', Maintenance: 'wrench', Other: 'wallet' }

const loadDashboard = async (vehicleId: string) => {
    const [fuel, services, other, reminders, economy] = await Promise.all([
        getFuelLogs(vehicleId), getServiceLogs(vehicleId), getOtherExpenses(vehicleId), getReminders(vehicleId), getFuelEconomy(vehicleId),
    ])
    // Newest fill-up with a known price first. Same day: the higher odometer is the later one.
    const lastFill = fuel.filter((f) => !f.detailsUnknown).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)[0]
    return {
        expenses: toExpenses(fuel, services, other),
        // The API already puts the most urgent reminder first.
        upcoming: reminders.filter((r) => !r.isDone),
        economy,
        lastFill,
    }
}

function ViewAll({ to }: { to: string }) {
    const t = useT()
    return (
        <Link to={to} className="inline-flex items-center gap-1 text-[11px] text-accent no-underline hover:opacity-80">
            {t('common.viewAll')} <Icon name="arrow" size={11} />
        </Link>
    )
}

function Skeleton({ rows = 3 }: { rows?: number }) {
    return (
        <div className="flex flex-col gap-2 animate-pulse">
            {Array.from({ length: rows }, (_, i) => <div key={i} className="h-10 bg-raised rounded" />)}
        </div>
    )
}

/** Placeholder shaped like the real Dashboard (bike card, stats, chart, reminders, activity) while it loads. */
/** A grey placeholder bar (skeleton). */
function Bar({ className }: { className: string }) {
    return <div className={`bg-raised rounded ${className}`} />
}

function DashboardSkeleton() {
    // Grey bars in the same places as the real content.
    const block = 'bg-surface border border-line rounded-xl'

    return (
        <div className="animate-pulse motion-reduce:animate-none" aria-hidden>
            {/* Active bike */}
            <div className={`${block} p-5 mb-3 flex items-end justify-between gap-4`}>
                <div className="flex flex-col gap-2">
                    <Bar className="h-2.5 w-20" />
                    <Bar className="h-4 w-36" />
                    <Bar className="h-3 w-24 mb-3" />
                    <Bar className="h-2.5 w-16" />
                    <Bar className="h-7 w-32" />
                </div>
                <div className="flex flex-col items-end gap-2">
                    <Bar className="h-7 w-14" />
                    <Bar className="h-2.5 w-16" />
                </div>
            </div>

            {/* Stat tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className={`${block} p-4 flex flex-col gap-2`}>
                        <Bar className="h-2.5 w-16" />
                        <Bar className="h-5 w-20" />
                        <Bar className="h-2.5 w-24" />
                    </div>
                ))}
            </div>

            {/* Fuel economy chart + upcoming reminders */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 mb-3">
                <div className={`${block} p-4 lg:col-span-3`}>
                    <Bar className="h-3 w-48 mb-4" />
                    <div className="flex items-end gap-2 h-36">
                        {[55, 70, 45, 80, 65, 90].map((h, i) => (
                            <div key={i} className="bg-raised rounded-t-sm flex-1" style={{ height: `${h}%` }} />
                        ))}
                    </div>
                </div>
                <div className={`${block} p-4 lg:col-span-2`}>
                    <Bar className="h-3 w-36 mb-4" />
                    <Skeleton />
                </div>
            </div>

            {/* Recent activity */}
            <div className={`${block} p-4`}>
                <Bar className="h-3 w-28 mb-4" />
                <Skeleton rows={4} />
            </div>
        </div>
    )
}

export default function DashboardPage() {
    const { vehicle, vehiclesLoading } = useBike()
    const { data, loading, error } = useVehicleData(vehicle?.id, loadDashboard)
    const { checklistHidden } = useOnboarding()
    const t = useT()
    // Whether to show Get started is known before anything is drawn, so the page appears in one go
    // (no bike card first and the checklist dropping in on top of it a moment later).
    const setup = useSetupSteps(vehicle, vehiclesLoading)

    // Still loading the bikes (the free API server can take a while to wake up), or the setup status.
    if ((vehiclesLoading && !vehicle) || (vehicle && !checklistHidden && setup.loading)) {
        return (
            <>
                <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />
                <DashboardSkeleton />
            </>
        )
    }

    if (!vehicle) {
        return (
            <>
                <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />
                {!checklistHidden && <div data-tour="checklist" className="mb-3"><SetupChecklist onHide={hideChecklist} setup={setup} /></div>}
                <div className="flex flex-col items-center text-center py-16 border border-dashed border-line rounded-xl">
                    <div className="w-14 h-14 rounded-full bg-raised flex items-center justify-center mb-4">
                        <Icon name="bike" size={24} className="text-muted" />
                    </div>
                    <div className="text-sm font-medium text-ink">{t('dashboard.noBike')}</div>
                    <p className="text-xs text-muted mt-1 mb-5">{t('dashboard.noBikeHelp')}</p>
                    <Link to="/garage"
                        className="h-8 px-3.5 inline-flex items-center rounded-md bg-accent text-on-accent text-xs font-medium
                             no-underline hover:opacity-90 transition-opacity">
                        {t('common.goToGarage')}
                    </Link>
                </div>
            </>
        )
    }

    const expenses = data?.expenses ?? []
    const thisMonth = expenses.filter((e) => monthOf(e.date) === monthOf(today()))
    const fuelThisMonth = thisMonth.filter((e) => e.category === 'Fuel')
    const economy = data?.economy.points.slice(-6) ?? []
    const average = data?.economy.averageKmPerLiter ?? null
    const lastFill = data?.lastFill
    const upcoming = data?.upcoming ?? []
    const next = upcoming[0]
    const due = dueReminders(upcoming)
    const dueOverdue = due.some((r) => r.status === 'overdue')
    const show = (value: string) => (loading ? '…' : value)

    return (
        <>
            <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitleBike', { bike: vehicle.name })} />
            <FormMessage text={error} />

            {/* First-visit checklist; Settings can bring it back after it's hidden */}
            {!checklistHidden && <div data-tour="checklist" className="mb-3"><SetupChecklist onHide={hideChecklist} setup={setup} /></div>}

            {/* Reminders that need attention now */}
            {due.length > 0 && (
                <Link to="/reminders"
                    className={`flex items-center gap-3 mb-3 p-3.5 rounded-xl border no-underline transition-colors hover:bg-raised
                        ${dueOverdue ? 'border-warn/40 bg-warn/5' : 'border-accent/40 bg-accent/5'}`}>
                    <Icon name="alert" size={16} className={dueOverdue ? 'text-warn' : 'text-accent'} />
                    <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-ink truncate">
                            {due[0].title} · {statusLabel[due[0].status].toLowerCase()}
                        </div>
                        <div className="text-[11px] text-muted truncate">
                            {leftText(due[0])}{due.length > 1 ? ` · ${t('dashboard.moreNeedAttention', { count: due.length - 1 })}` : ''}
                        </div>
                    </div>
                    <Icon name="arrow" size={14} className="text-faint" />
                </Link>
            )}

            {/* Active bike */}
            <div className="flex items-end justify-between gap-4 bg-surface border border-line rounded-xl p-5 mb-3">
                <div>
                    <div className="flex items-center gap-1.5 mb-2">
                        <span className="w-1 h-1 rounded-full bg-accent" />
                        <Label>{t('dashboard.activeRide')}</Label>
                    </div>
                    <div className="text-base font-medium text-ink">{vehicle.name}</div>
                    <div className="text-xs text-faint mb-4">
                        {vehicle.year}{vehicle.plateNumber ? ` · ${vehicle.plateNumber}` : ''}
                    </div>
                    <Label>{t('dashboard.odometer')}</Label>
                    <div className="font-mono text-2xl text-ink tracking-tight mt-0.5">{km(vehicle.odometer)}</div>
                </div>
                <div className="text-right">
                    <div className="font-mono text-2xl text-ok tracking-tight">
                        {show(average !== null ? average.toFixed(1) : '—')}
                    </div>
                    <Label>{t('dashboard.kmlAvg')}</Label>
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                <Stat label={t('dashboard.thisMonth')} value={show(peso(sumCost(thisMonth)))} sub={withUnknown(t('dashboard.totalSpent'), thisMonth)} tone="accent" />
                <Stat label={t('dashboard.fuelThisMonth')} value={show(peso(sumCost(fuelThisMonth)))} sub={withUnknown(t('dashboard.onFillUps'), fuelThisMonth)} />
                <Stat label={t('dashboard.fuelPrice')} value={show(lastFill && lastFill.liters > 0 ? `₱${(lastFill.cost / lastFill.liters).toFixed(1)}` : '—')}
                    sub={t('dashboard.perLiter')} />
                <Stat label={t('dashboard.nextDue')} value={show(next ? leftText(next) : '—')} sub={next?.title}
                    tone={next ? statusTone[next.status] : 'ink'} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 mb-3">
                <Card title={t('dashboard.economyChart')} action={<ViewAll to="/fuel" />} className="lg:col-span-3">
                    {loading
                        ? <div className="h-40 bg-raised rounded animate-pulse" />
                        : <BarChart bars={economy.map((p) => ({
                            label: formatDate(p.date).split(',')[0], value: p.kmPerLiter, display: p.kmPerLiter.toFixed(1),
                        }))} />}
                </Card>

                <Card title={t('dashboard.upcoming')} action={<ViewAll to="/reminders" />} className="lg:col-span-2">
                    {loading && <Skeleton />}
                    {!loading && upcoming.length === 0 && <p className="text-xs text-faint py-6 text-center">{t('dashboard.noReminders')}</p>}
                    {!loading && upcoming.slice(0, 3).map((r) => (
                        <div key={r.id} className="flex items-center justify-between gap-3 py-2.5 border-t border-line first:border-0 first:pt-0">
                            <div className="min-w-0">
                                <div className="text-xs font-medium text-ink truncate">{r.title}</div>
                                <div className="font-mono text-[10px] text-faint mt-0.5">{leftText(r)}</div>
                            </div>
                            <Badge tone={statusTone[r.status]}>{statusLabel[r.status]}</Badge>
                        </div>
                    ))}
                </Card>
            </div>

            <Card title={t('dashboard.recent')} action={<ViewAll to="/expenses" />}>
                {loading && <Skeleton />}
                {!loading && expenses.length === 0 && (
                    <p className="text-xs text-faint py-6 text-center">{t('dashboard.noActivity')}</p>
                )}
                {!loading && expenses.slice(0, 5).map((e) => (
                    <div key={e.id} className="flex items-center gap-3 py-2.5 border-t border-line first:border-0 first:pt-0 last:pb-0">
                        <div className="w-7 h-7 rounded-md border border-line bg-raised flex items-center justify-center shrink-0 text-accent">
                            <Icon name={categoryIcon[e.category]} size={13} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-ink truncate">{e.label}</div>
                            <div className="text-[11px] text-faint">{t(`category.${e.category}`)} · {formatDate(e.date)}</div>
                        </div>
                        <div className="font-mono text-xs text-ink">{costText(e)}</div>
                    </div>
                ))}
            </Card>
        </>
    )
}
