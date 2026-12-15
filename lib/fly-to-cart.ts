/** A small copy of the product photo flies into the cart button, so people see where it went. */
export function flyToCart(button: Element) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const photo = button.closest('article')?.querySelector('img')
  const cart = document.querySelector('[data-cart-button]')
  if (!photo || !cart || button.closest('dialog')) return
  const from = photo.getBoundingClientRect()
  const to = cart.getBoundingClientRect()
  const copy = photo.cloneNode() as HTMLImageElement
  const size = Math.min(from.width, from.height, 220)
  copy.removeAttribute('class')
  copy.alt = ''
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, { position: 'fixed', zIndex: '70', left: `${from.left + (from.width - size) / 2}px`, top: `${from.top + (from.height - size) / 2}px`, width: `${size}px`, height: `${size}px`, objectFit: 'contain', background: '#fff', borderRadius: '1.25rem', pointerEvents: 'none', boxShadow: '0 1rem 2.5rem rgb(22 40 63 / 0.25)' })
  document.body.append(copy)
  const x = to.left + to.width / 2 - from.left - from.width / 2
  const y = to.top + to.height / 2 - from.top - from.height / 2
  copy.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${x * 0.25}px, ${Math.min(y * 0.35, 0) - 40}px) scale(0.72) rotate(-7deg)`, opacity: 1, offset: 0.4 },
    { transform: `translate(${x}px, ${y}px) scale(0.08) rotate(10deg)`, opacity: 0.7 },
  ], { duration: 780, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }).finished.then(() => bumpCart(), () => undefined).finally(() => copy.remove())
}

export function bumpCart() {
  document.querySelector('[data-cart-button]')?.animate([{ transform: 'none' }, { transform: 'scale(1.22) rotate(-8deg)' }, { transform: 'scale(0.95)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
}
