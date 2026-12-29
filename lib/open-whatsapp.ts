const isPhone = () => /Android|iPhone|iPod/i.test(navigator.userAgent)

/**
 * Opens WhatsApp with the order already typed, without another tap, and says whether that worked.
 * Phone: starts the app. The website goes to the background when it opens; without WhatsApp nothing happens and the page stays.
 * Computer: a new tab, which the browser may refuse.
 * Nobody can see from here whether the customer pressed Send.
 */
export function openWhatsApp(link: string, onOpen: () => void, onFail: () => void) {
  if (!isPhone()) {
    const tab = window.open('', '_blank')
    if (!tab) return onFail()
    tab.opener = null
    tab.location.href = link
    return onOpen()
  }
  const { pathname, searchParams } = new URL(link)
  const stop = () => { document.removeEventListener('visibilitychange', hidden); window.clearTimeout(slow); window.clearTimeout(end) }
  const hidden = () => { if (document.hidden) { stop(); onOpen() } }
  const slow = window.setTimeout(onFail, 4_000)
  // The phone may ask "Open in WhatsApp?" first, so a late yes still counts.
  const end = window.setTimeout(stop, 20_000)
  document.addEventListener('visibilitychange', hidden)
  // Some browsers throw an error instead when WhatsApp is not installed.
  try { window.location.href = `whatsapp://send?phone=${pathname.slice(1)}&text=${encodeURIComponent(searchParams.get('text') || '')}` } catch { stop(); onFail() }
}
