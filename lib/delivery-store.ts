import { revalidateTag, unstable_cache } from 'next/cache'
import { NO_DELIVERY, type Delivery, type Place } from '@/lib/delivery-places'
import { WEEK } from '@/lib/page-life'
import { isStoreReady, readFile, saveFile } from '@/lib/photo-store'
import saved from '@/public/delivery-places.json'

// What the team changed on the delivery page: places of their own, charges, and places switched off.
// The list of the courier itself stays in public/delivery-places.json.
const FILE = 'settings/delivery.json', TAG = 'delivery'
export const MOST_OWN = 300, MOST_CHARGE = 5000
export type Change = { charge?: number; off?: true; by: string; at: string }
export type DeliverySettings = { own: Place[]; changes: Record<string, Change> }

export const COURIER_PLACES = saved as Place[]
export const isCharge = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MOST_CHARGE

async function read(): Promise<DeliverySettings> {
  const file = await readFile(FILE)
  const data = file ? JSON.parse(await file.text()) : null
  return { own: Array.isArray(data?.own) ? data.own : [], changes: data?.changes && typeof data.changes === 'object' ? data.changes : {} }
}
const cached = unstable_cache(read, ['delivery-v1'], { revalidate: WEEK, tags: [TAG] })

/** The newest settings, for the team. Throws when they cannot be read, so that nothing is saved over them. */
export const readDelivery = () => read()

/** For customers. null when the settings cannot be read: then the team tells the charge on the phone. */
export async function getDelivery(): Promise<Delivery | null> {
  if (!isStoreReady()) return NO_DELIVERY
  try {
    const { own, changes } = await cached(), list = Object.entries(changes)
    return { own, charges: Object.fromEntries(list.filter(([, change]) => isCharge(change.charge)).map(([code, change]) => [code, change.charge!])), off: list.filter(([, change]) => change.off).map(([code]) => code) }
  } catch (error) {
    console.error('Delivery settings could not be read', error instanceof Error ? error.message : 'unknown error')
    return null
  }
}

let queue: Promise<unknown> = Promise.resolve()
/** Changes the settings one after the other, so that two people do not undo each other. The change returns a text when it is not possible. */
export function changeDelivery(change: (settings: DeliverySettings) => string | void): Promise<{ settings: DeliverySettings; problem?: string }> {
  const work = queue.then(async () => {
    const settings = await read(), problem = change(settings)
    if (problem) return { settings, problem }
    await saveFile(FILE, JSON.stringify(settings), 'application/json')
    revalidateTag(TAG, { expire: 0 })
    return { settings }
  })
  queue = work.catch(() => undefined)
  return work
}
