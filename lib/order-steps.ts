/** The steps of an order, in the order in which the team does them. */
export const ORDER_STEPS = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered'] as const
/** Two ticks beside the steps. They can be done in any order and never stop the next step. */
export const ORDER_TICKS = ['medipro', 'courier'] as const
export type OrderTick = (typeof ORDER_TICKS)[number]
export const STEP_NAMES: Record<string, string> = { received: 'New', accepted: 'Accepted', medipro: 'Entered in Medipro', courier: 'Entered in Nepal Can Move', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }
/** Until 2 January 2027 the ticks were steps, so a few orders can still have one as their status. They are accepted orders. */
export const stepOf = (status: string) => ((ORDER_TICKS as readonly string[]).includes(status) ? 'accepted' : status)

export type StepEntry = { status: string; at: string; by?: string; name?: string }
/** When each step was done and by whom. After a step back, the later steps are open again. */
export function doneSteps(history: StepEntry[] | null | undefined, status: string) {
  const until = status === 'cancelled' ? ORDER_STEPS.length : ORDER_STEPS.indexOf(stepOf(status) as never)
  return ORDER_STEPS.map((step, place) => ({ step, done: place <= until && (status !== 'cancelled' || !!history?.some((entry) => entry.status === step)), entry: history?.findLast((entry) => entry.status === step) }))
}
/** Who ticked it and when. undefined: not ticked. The history has "medipro" for a tick and "medipro-off" when somebody took it away. */
export function tickOf(history: StepEntry[] | null | undefined, tick: OrderTick) {
  const last = history?.findLast((entry) => entry.status === tick || entry.status === `${tick}-off`)
  return last?.status === tick ? last : undefined
}
/** On the shop computer everybody uses one login, so the person chooses their name. It stays until the browser is closed. */
export const WHO_KEY = 'medglow-who'
/** The page of one order in the portal of Nepal Can Move. */
export const courierLink = (number: string) => `https://portal.nepalcanmove.com/accounts/staffs/order/${number}`

// ---- Payment
export const PAY_METHODS = { cash: 'Cash', esewa: 'eSewa', khalti: 'Khalti', fonepay: 'Fonepay', bank: 'Bank transfer', courier: 'Collected by Nepal Can Move' } as const
export type PayMethod = keyof typeof PAY_METHODS
export type Payment = { amount: number; method: PayMethod; at: string; by?: string; name?: string }
export type PaymentState = 'due' | 'part' | 'paid'
type Money = { subtotal: number | string; delivery_charge?: number | string | null; payments?: Payment[] | null }
/** What the order costs, what is paid, and what is still to pay. */
export function moneyOf(order: Money) {
  const total = Number(order.subtotal) + Number(order.delivery_charge ?? 0), paid = (order.payments || []).reduce((sum, payment) => sum + Number(payment.amount), 0), due = Math.max(0, total - paid)
  return { total, paid, due, state: (paid <= 0 ? 'due' : due > 0 ? 'part' : 'paid') as PaymentState }
}
