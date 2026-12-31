/** The steps of an order, in the order in which the team does them. */
export const ORDER_STEPS = ['received', 'accepted', 'medipro', 'courier', 'packed', 'out_for_delivery', 'delivered'] as const
export const STEP_NAMES: Record<string, string> = { received: 'New', accepted: 'Accepted', medipro: 'Entered in Medipro', courier: 'Entered in Nepal Can Move', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }

export type StepEntry = { status: string; at: string; by?: string; name?: string }
/** When each step was done and by whom. After a step back, the later steps are open again. */
export function doneSteps(history: StepEntry[] | null | undefined, status: string) {
  const until = status === 'cancelled' ? ORDER_STEPS.length : ORDER_STEPS.indexOf(status as never)
  return ORDER_STEPS.map((step, place) => ({ step, done: place <= until && (status !== 'cancelled' || !!history?.some((entry) => entry.status === step)), entry: history?.findLast((entry) => entry.status === step) }))
}
/** On the shop computer everybody uses one login, so the person chooses their name. It stays until the browser is closed. */
export const WHO_KEY = 'medglow-who'
