import { safeHtml } from '@/lib/mail'
import { siteConfig } from '@/lib/site-config'

// The look of the order emails. Email programs know little CSS, so everything is a table with its style written on it.
// Words typed by people always go through safeHtml.

const NAVY = '#1f3247', GOLD = '#b98a3b', INK = '#1c2733', SOFT = '#5b6773', LINE = '#dde2e7', PALE = '#f4f6f8'
const font = 'font-family:Arial,Helvetica,sans-serif;'
const phoneLink = `<a href="tel:${siteConfig.phone}" style="color:${NAVY}">${siteConfig.phoneLabel}</a>`

export const mailHeading = (words: string) => `<h2 style="${font}margin:26px 0 8px;font-size:15px;line-height:1.3;color:${NAVY}">${safeHtml(words)}</h2>`
export const mailText = (words: string) => `<p style="margin:0 0 12px">${safeHtml(words)}</p>`
export const mailButton = (words: string, url: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px"><tr><td style="background:${NAVY};border-radius:6px"><a href="${safeHtml(url)}" style="${font}display:inline-block;padding:12px 22px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">${safeHtml(words)}</a></td></tr></table>`
export const mailNote = (words: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td style="background:#fbf5ea;border-left:4px solid ${GOLD};padding:11px 14px;font-weight:bold">${safeHtml(words)}</td></tr></table>`
export const mailSteps = (steps: string[]) => `<ol style="margin:0;padding-left:22px">${steps.map((step) => `<li style="margin:0 0 6px">${safeHtml(step)}</li>`).join('')}</ol>`

/** Two columns: what it is, and the value. Rows without a value are left out. `href` makes the value a link. */
export function mailFacts(rows: { name: string; value: string; href?: string }[]) {
  const cell = `padding:8px 12px;border:1px solid ${LINE};text-align:left;vertical-align:top;`
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">${rows.filter(({ value }) => value).map(({ name, value, href }) =>
    `<tr><th scope="row" width="34%" style="${cell}background:${PALE};font-weight:normal;color:${SOFT}">${safeHtml(name)}</th><td style="${cell}word-break:break-word">${href ? `<a href="${safeHtml(href)}" style="color:${NAVY};font-weight:bold">${safeHtml(value)}</a>` : safeHtml(value)}</td></tr>`).join('')}</table>`
}

/** The products of an order, with the sums below. */
export function mailProducts(items: { name: string; quantity: number; price: string; amount: string }[], sums: { name: string; value: string }[]) {
  const cell = `padding:9px 8px;border-bottom:1px solid ${LINE};vertical-align:top;`, head = `padding:9px 8px;background:${NAVY};color:#ffffff;font-size:13px;font-weight:bold;`
  const last = sums.length - 1
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px"><tr><th scope="col" style="${head}text-align:left">Product</th><th scope="col" style="${head}text-align:center">Qty</th><th scope="col" style="${head}text-align:right">Price</th><th scope="col" style="${head}text-align:right">Amount</th></tr>`
    + items.map((item) => `<tr><td style="${cell}text-align:left">${safeHtml(item.name)}</td><td style="${cell}text-align:center">${item.quantity}</td><td style="${cell}text-align:right;white-space:nowrap">${safeHtml(item.price)}</td><td style="${cell}text-align:right;white-space:nowrap">${safeHtml(item.amount)}</td></tr>`).join('')
    + sums.map(({ name, value }, index) => { const style = index === last ? `padding:11px 8px;background:${PALE};font-size:16px;font-weight:bold;color:${NAVY};` : 'padding:8px 8px 4px;'; return `<tr><td colspan="2" style="${style}text-align:right">${safeHtml(name)}</td><td colspan="2" style="${style}text-align:right">${safeHtml(value)}</td></tr>` }).join('')
    + '</table>'
}

/** The frame of every order email: the shop's name on top, the content, and how to reach the shop. */
export function mailPage({ title, preview, body, team }: { title: string; preview: string; body: string; team?: boolean }) {
  const foot = team ? 'This email goes to the MedGlow team. Please do not forward it: it holds a customer\'s phone number and address.'
    : `Questions? Call or WhatsApp ${phoneLink}<br>${safeHtml(siteConfig.address)}<br>${safeHtml(siteConfig.hours)}<br>VAT number ${siteConfig.vat} &nbsp;|&nbsp; <a href="${siteConfig.url}" style="color:${NAVY}">medglowpharmacy.com.np</a>`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeHtml(title)}</title></head><body style="margin:0;padding:0;background:#e9edf1">`
    + `<div style="display:none;max-height:0;overflow:hidden">${safeHtml(preview)}</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9edf1"><tr><td align="center" style="padding:20px 8px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px">`
    + `<tr><td style="${font}background:${NAVY};border-bottom:4px solid ${GOLD};border-radius:8px 8px 0 0;padding:18px 20px;font-size:20px;font-weight:bold;color:#ffffff">MedGlow Pharmacy</td></tr>`
    + `<tr><td style="${font}padding:24px 20px 26px;font-size:15px;line-height:1.5;color:${INK}"><h1 style="${font}margin:0 0 14px;font-size:22px;line-height:1.25;color:${NAVY}">${safeHtml(title)}</h1>${body}</td></tr>`
    + `<tr><td style="${font}background:${PALE};border-top:1px solid ${LINE};border-radius:0 0 8px 8px;padding:16px 20px;font-size:13px;line-height:1.6;color:${SOFT}">${foot}</td></tr>`
    + '</table></td></tr></table></body></html>'
}
