'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { formatNPR } from '@/lib/product-types'
import { adToBs, bsToAd, formatBs, getTodayAd, getTodayBs } from '@/lib/nepali-date'

type Report = Record<string, any>
const fields = [
  ['total_sales', 'Total sales'], ['total_customers', 'Total customers'], ['offline_customers', 'Offline customers'], ['online_customers', 'Online customers'], ['offline_sales', 'Offline sales'],
  ['tiktok_customers', 'TikTok customers'], ['tiktok_sales', 'TikTok sales'], ['instagram_customers', 'Instagram customers'], ['instagram_sales', 'Instagram sales'],
  ['whatsapp_customers', 'WhatsApp customers'], ['whatsapp_sales', 'WhatsApp sales'], ['expenses', 'Expenses'],
] as const
const money = (n: number) => formatNPR(Number(n || 0))
const average = (rows: Report[], key: string) => rows.length ? rows.reduce((sum, row) => sum + Number(row[key] || 0), 0) / rows.length : 0

export default function AdminReportsTab() {
  const [reports, setReports] = useState<Report[]>([])
  const [error, onError] = useState('')
  const [done, setDone] = useState('')
  const onRefresh = useCallback(() => adminFetch<{ reports: Report[] }>('/api/admin/reports').then((data) => setReports(data.reports || [])).catch((problem) => onError(errorText(problem))), [])
  const onSuccess = (message: string) => { onError(''); setDone(message) }
  useEffect(() => { onRefresh() }, [onRefresh])
  const [dateSystem, setDateSystem] = useState<'bs' | 'ad'>('bs')
  const [range, setRange] = useState('month')
  const [form, setForm] = useState<Record<string, any>>({ reportDate: getTodayBs() })
  const [importing, setImporting] = useState(false)
  const filtered = useMemo(() => {
    if (range === 'all') return reports
    const limit = Date.now() - (range === 'year' ? 365 : 31) * 86400000
    return reports.filter((row) => new Date(row.report_date).getTime() >= limit)
  }, [reports, range])
  const totalSales = filtered.reduce((sum, row) => sum + Number(row.total_sales || 0), 0)
  const expenses = filtered.reduce((sum, row) => sum + Number(row.expenses || 0), 0)
  const customers = filtered.reduce((sum, row) => sum + Number(row.total_customers || 0), 0)
  const onlineCustomers = filtered.reduce((sum, row) => sum + Number(row.online_customers || 0), 0)
  const netSales = totalSales - expenses
  const maxSalesValue = filtered.length ? Math.max(...filtered.map((row) => Number(row.total_sales || 0))) : 0
  const averageCustomers = average(filtered, 'total_customers')
  const maxCustomers = filtered.length ? Math.max(...filtered.map((row) => Number(row.total_customers || 0))) : 0
  const averageNetSales = average(filtered, 'total_sales') - average(filtered, 'expenses')
  const update = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }))
  const importWorkbook = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch('/api/admin/reports/import', { method: 'POST', credentials: 'same-origin', body })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to import workbook')
      onRefresh(); onSuccess(`${data.imported} report rows imported successfully`)
    } catch (error) { onError(error instanceof Error ? error.message : 'Unable to import workbook') }
    finally { setImporting(false) }
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const response = await fetch('/api/admin/reports', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, dateSystem, reportDate: form.reportDate }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to save report')
      setForm({ reportDate: dateSystem === 'bs' ? getTodayBs() : getTodayAd() })
      onRefresh(); onSuccess('Daily report saved successfully')
    } catch (error) { onError(error instanceof Error ? error.message : 'Unable to save report') }
  }
  const deleteReport = async (id: string) => {
    if (!window.confirm('Delete this daily report? This cannot be undone.')) return
    try {
      const response = await fetch('/api/admin/reports', { method: 'DELETE', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to delete report')
      onRefresh(); onSuccess('Report deleted')
    } catch (error) { onError(error instanceof Error ? error.message : 'Unable to delete report') }
  }
  const switchDateSystem = (system: 'bs' | 'ad') => { setDateSystem(system); update('reportDate', system === 'bs' ? getTodayBs() : getTodayAd()) }
  const maxSales = Math.max(...filtered.map((row) => Number(row.total_sales || 0)), 1)

  const tiles = [
    ['Sales', money(totalSales), `Best day ${money(maxSalesValue)}`],
    ['Expenses', money(expenses), ''],
    ['Sales minus expenses', money(netSales), `${money(averageNetSales)} a day`],
    ['Customers', customers.toLocaleString('en-IN'), `${averageCustomers.toFixed(1)} a day, most ${maxCustomers}`],
  ]
  const days = filtered.slice().reverse()

  return (
    <>
      <AdminHeading title="Reports" text="Daily sales and customers, by Nepali date.">
        <select aria-label="Period" value={range} onChange={(event) => setRange(event.target.value)} className="field mt-0 w-auto"><option value="month">Last 31 days</option><option value="year">Last year</option><option value="all">All records</option></select>
      </AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {done && <p role="status" className="note-ok mb-4">{done}</p>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{tiles.map(([label, value, hint]) => <div key={label} className="rounded-2xl border border-border bg-card p-4 sm:p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold sm:text-2xl">{value}</p>{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}</div>)}</div>
      <p className="mt-3 text-sm text-muted-foreground">{onlineCustomers.toLocaleString('en-IN')} online customers, {(customers - onlineCustomers).toLocaleString('en-IN')} at the store.</p>

      <section className="panel mt-6" aria-labelledby="trend-title">
        <h2 id="trend-title" className="text-lg font-semibold">Sales each day</h2>
        {days.length ? <div className="mt-5 flex h-52 items-end gap-1 overflow-x-auto border-b border-border">{days.map((row) => <div key={row.id} className="flex h-full min-w-6 flex-1 flex-col justify-end" title={`${formatBs(row.report_date)}: ${money(row.total_sales)}`}><div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(2, Number(row.total_sales || 0) / maxSales * 100)}%` }} /></div>)}</div> : <p className="py-10 text-center text-muted-foreground">No reports in this period yet.</p>}
        {days.length > 1 && <p className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{days[0].bs_date || adToBs(days[0].report_date)}</span><span>{days[days.length - 1].bs_date || adToBs(days[days.length - 1].report_date)}</span></p>}
      </section>

      <form data-edit onSubmit={submit} className="panel mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Add a day</h2>
          <div className="flex flex-wrap gap-2"><a href="/templates/report-upload-template.csv" download className="btn btn-outline btn-small">Excel template</a><label className="btn btn-outline btn-small cursor-pointer">{importing ? 'Importing…' : 'Import Excel or CSV'}<input type="file" accept=".xlsx,.csv" onChange={importWorkbook} disabled={importing} className="sr-only" /></label></div>
        </div>
        <div className="mt-4 flex gap-2">{(['bs', 'ad'] as const).map((system) => <button key={system} type="button" aria-pressed={dateSystem === system} onClick={() => switchDateSystem(system)} className="chip">{system === 'bs' ? 'Nepali date' : 'English date'}</button>)}</div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="label">Date<input required type="text" inputMode="numeric" placeholder={dateSystem === 'bs' ? '2083-05-12' : '2026-08-28'} value={form.reportDate || ''} onChange={(event) => update('reportDate', event.target.value)} className="field" /></label>
          {fields.map(([key, label]) => <label key={key} className="label">{label}<input type="number" min="0" inputMode="decimal" step={key.includes('customers') ? '1' : '0.01'} value={form[key] ?? ''} onChange={(event) => update(key, event.target.value)} className="field" /></label>)}
          <label className="label sm:col-span-2 lg:col-span-3">Notes<textarea rows={2} maxLength={2000} value={form.notes || ''} onChange={(event) => update('notes', event.target.value)} className="field" /></label>
        </div>
        <button type="submit" className="btn btn-primary mt-5">Save this day</button>
        <p className="mt-2 text-sm text-muted-foreground">Saving the same date again replaces that day.</p>
      </form>

      <h2 className="mb-3 mt-9 text-lg font-semibold">All days</h2>
      {!filtered.length ? <AdminEmpty>No reports in this period yet.</AdminEmpty> : (
        <div className="relative overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[60rem] text-left text-sm">
            <thead className="border-b border-border bg-muted text-muted-foreground"><tr>{['Date', 'Sales', 'Expenses', 'Customers', 'At the store', 'TikTok', 'Instagram', 'WhatsApp', ''].map((heading, index) => <th key={index} className="whitespace-nowrap px-4 py-3 font-medium">{heading || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">{filtered.map((row) => <tr key={row.id}><td className="whitespace-nowrap px-4 py-3 font-medium">{row.bs_date || formatBs(row.report_date)}<span className="block text-xs font-normal text-muted-foreground">{row.report_date}</span></td><td className="px-4 py-3">{money(row.total_sales)}</td><td className="px-4 py-3">{money(row.expenses)}</td><td className="px-4 py-3">{row.total_customers}</td>{['offline', 'tiktok', 'instagram', 'whatsapp'].map((source) => <td key={source} className="px-4 py-3">{money(row[`${source}_sales`])}<span className="block text-xs text-muted-foreground">{row[`${source}_customers`]} customers</span></td>)}<td className="px-4 py-3"><button data-edit type="button" onClick={() => deleteReport(row.id)} className="btn btn-danger btn-small">Delete</button></td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  )
}
