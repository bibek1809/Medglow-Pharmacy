'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Check, Mail } from 'lucide-react'
import { CAREERS } from '@/lib/careers'
import { siteConfig } from '@/lib/site-config'

const EXPERIENCE = ['No experience yet', 'Less than 1 year', '1 to 3 years', 'More than 3 years']

/** Writes the application as an email. The applicant adds a CV and presses Send, so nothing is stored on the website. */
export default function CareerForm() {
  const [jobId, setJobId] = useState(CAREERS[0]?.id || '')
  const [form, setForm] = useState({ name: '', phone: '', experience: EXPERIENCE[0], extra: '', about: '' })
  const [opened, setOpened] = useState(false)
  const [copied, setCopied] = useState(false)
  const job = CAREERS.find((item) => item.id === jobId) || CAREERS[0]

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('job')
    if (CAREERS.some((item) => item.id === wanted)) setJobId(wanted as string)
  }, [])

  if (!job) return <p className="note-ok mt-8">We have no open jobs right now. You can still send your CV to {siteConfig.email}.</p>

  const subject = `Job application: ${job.title}${form.name ? `, ${form.name.trim()}` : ''}`
  const body = [
    'Hello MedGlow Pharmacy,',
    `I would like to apply for the ${job.title} job.`,
    [`Name: ${form.name.trim()}`, `Mobile: ${form.phone.trim()}`, `Experience: ${form.experience}`, form.extra.trim() && `${job.extra.label.replace(/ \(.*/, '')}: ${form.extra.trim()}`].filter(Boolean).join('\n'),
    form.about.trim(),
    'I have attached my CV.',
    `Thank you,\n${form.name.trim()}`,
  ].filter(Boolean).join('\n\n')
  const mailApp = `mailto:${siteConfig.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(siteConfig.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  const submit = (event: FormEvent) => {
    event.preventDefault()
    // Phones have a mail app. Many computers do not, so there Gmail opens in a new tab.
    if (window.matchMedia('(pointer: coarse)').matches) window.location.href = mailApp
    else window.open(gmail, '_blank', 'noopener,noreferrer')
    setOpened(true)
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(`To: ${siteConfig.email}\nSubject: ${subject}\n\n${body}`); setCopied(true) } catch { /* the address is on the page */ }
  }
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) })

  return (
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_26rem] lg:gap-14">
      <fieldset>
        <legend className="text-lg font-semibold">Choose a job</legend>
        <div className="mt-4 space-y-3">
          {CAREERS.map((item) => {
            const chosen = item.id === job.id
            return (
              <label key={item.id} className={`block cursor-pointer rounded-2xl border p-5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring sm:p-6 ${chosen ? 'border-primary bg-secondary' : 'border-border bg-card hover:border-primary'}`}>
                <span className="flex items-start justify-between gap-4">
                  <span><span className="block font-display text-xl font-semibold tracking-[-0.01em]">{item.title}</span><span className="mt-1 block text-muted-foreground">{item.short}</span></span>
                  <input type="radio" name="job" value={item.id} checked={chosen} onChange={() => { setJobId(item.id); setForm({ ...form, extra: '' }); setOpened(false) }} className="mt-1.5 size-5 shrink-0 accent-primary" />
                </span>
                {chosen && <span className="mt-4 block space-y-2 border-t border-border pt-4">{item.tasks.map((task) => <span key={task} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />{task}</span>)}</span>}
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="panel lg:sticky lg:top-24">
        <h2 className="text-xl font-semibold">Apply for {job.title}</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">We write the email for you. Add your CV and press Send.</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="label">Your name<input required minLength={3} maxLength={60} autoComplete="name" className="field" {...field('name')} /></label>
          <label className="label">Mobile number<input required type="tel" inputMode="tel" maxLength={25} pattern="[0-9+ \-]{7,25}" title="Use numbers only" autoComplete="tel" placeholder="98XXXXXXXX" className="field" {...field('phone')} /></label>
          <label className="label">Experience<select className="field" {...field('experience')}>{EXPERIENCE.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="label">{job.extra.label}<input maxLength={200} placeholder={job.extra.placeholder} className="field" {...field('extra')} /></label>
          <label className="label">Why do you want to join us?<textarea rows={3} maxLength={600} className="field" {...field('about')} /></label>
          <button type="submit" className="btn btn-primary w-full"><Mail className="size-4" aria-hidden="true" />Continue to email</button>
        </form>
        {opened && (
          <div role="status" className="note-ok mt-4 space-y-2">
            <p className="font-semibold">Now add your CV and press Send.</p>
            <p>Email did not open? <a href={gmail} target="_blank" rel="noopener noreferrer" className="text-link">Open Gmail</a>, <a href={mailApp} className="text-link">open your mail app</a> or <button type="button" onClick={copy} className="text-link">{copied ? 'copied' : 'copy the email'}</button>.</p>
          </div>
        )}
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Applications go to <span className="break-all">{siteConfig.email}</span>. This website does not keep your details. We never ask for money to apply.</p>
      </div>
    </div>
  )
}
