import type { Product } from '@/lib/product-types'

type Art = Pick<Product, 'department' | 'category' | 'name' | 'brand'>
type Shape = 'tube' | 'pump' | 'bottle' | 'dropper' | 'jar' | 'stick' | 'bar' | 'sachet' | 'pack' | 'box'

// The kind of pack is read from the product name first, then from its category.
const SHAPES: [RegExp, Shape][] = [
  [/lip ?balm|lipcare|lip (care|shield|treatment)|lipz|glolip/, 'stick'],
  [/sheet mask|face pack|patch|strip/, 'sachet'],
  [/diaper|pants?\b|wipes?|waterwiper|-(nb|s|m|l|xl|xxl) ?\d+ pcs|mumbuds|cocoon ?buds|mamy ?poko/, 'pack'],
  [/gift|set\b|kit|collection|brush|teether|pacifier|feeder|shield|bib|buds|soother/, 'box'],
  [/soap|bar\b|bathing|tedibar/, 'bar'],
  [/serum|ampoule|peel|essence|aha-bha/, 'dropper'],
  [/body ?wash|shower|shampoo|liquid soap|laundry|foaming|head-to-toe/, 'pump'],
  [/toner|mist|spray|oil|micellar|h2o|h20|glycerine|milk|powder/, 'bottle'],
  [/lotion/, 'pump'],
  [/massager/, 'box'],
  [/hair mask/, 'jar'],
  [/whitening cream|night|butter|ghee cream|balm|lipidz|vaseline|vaslin|snail|retinal cream|bamboo/, 'jar'],
]

export function packShape(product: Art): Shape {
  const name = product.name.toLowerCase()
  const byName = SHAPES.find(([words]) => words.test(name))
  if (byName) return byName[1]
  const category = product.category.toLowerCase()
  if (/diaper|wipes/.test(category)) return 'pack'
  if (/mask|patch/.test(category)) return 'sachet'
  if (/gift|feeding|oral/.test(category)) return 'box'
  if (/serum|peel/.test(category)) return 'dropper'
  return 'tube'
}

/** Shop colours: what the product is for decides the colour of the pack. */
function tone(product: Art) {
  const words = `${product.category} ${product.name}`.toLowerCase()
  if (product.department === 'baby-care') return { body: '#9db8c9', cap: '#f6f8f9', ink: '#0b2747' }
  if (product.department === 'hair-care') return { body: '#6d7f72', cap: '#e8ebe6', ink: '#ffffff' }
  if (/sun|spf|uv/.test(words)) return { body: '#e6bd68', cap: '#ffffff', ink: '#2c2108' }
  if (/wash|cleans|soap|scrub|toner/.test(words)) return { body: '#5f7c8a', cap: '#e9eef0', ink: '#ffffff' }
  if (/serum|peel|essence|eye/.test(words)) return { body: '#1d4a7c', cap: '#d9b26a', ink: '#ffffff' }
  if (/\blip\b|lip ?balm/.test(words)) return { body: '#c98f86', cap: '#f3e3df', ink: '#33120d' }
  return { body: '#e3e0d8', cap: '#46575e', ink: '#16283f' }
}

// Where the name is written on each pack, in percent of the picture: left, top, width, height.
const LABEL: Record<Shape, [number, number, number, number]> = {
  tube: [31, 19, 38, 46],
  pump: [29, 39, 42, 44],
  bottle: [32, 34, 36, 50],
  dropper: [31, 49, 38, 35],
  jar: [21, 49, 58, 29],
  stick: [36, 45, 28, 41],
  bar: [17, 40, 66, 31],
  sachet: [25, 24, 50, 54],
  pack: [19, 33, 62, 43],
  box: [23, 29, 54, 49],
}

function Pack({ shape, body, cap }: { shape: Shape; body: string; cap: string }) {
  const line = { stroke: '#0b2747', strokeOpacity: 0.14, strokeWidth: 0.6 }
  switch (shape) {
    case 'pump': return <><path d="M47 12h17q4 0 4 4v2H54v9h-7z" fill={cap} {...line} /><rect x="41" y="26" width="18" height="8" rx="2" fill={cap} {...line} /><path d="M27 43q0-9 9-9h28q9 0 9 9v40q0 5-5 5H32q-5 0-5-5z" fill={body} {...line} /></>
    case 'bottle': return <><rect x="40" y="13" width="20" height="13" rx="2.5" fill={cap} {...line} /><path d="M30 39q0-8 8-11l2-2h20l2 2q8 3 8 11v44q0 5-5 5H35q-5 0-5-5z" fill={body} {...line} /></>
    case 'dropper': return <><rect x="45" y="8" width="10" height="15" rx="5" fill={cap} {...line} /><rect x="41" y="22" width="18" height="15" rx="2" fill={cap} {...line} /><path d="M29 50q0-10 10-12h22q10 2 10 12v33q0 5-5 5H34q-5 0-5-5z" fill={body} {...line} /></>
    case 'jar': return <><rect x="18" y="29" width="64" height="17" rx="4" fill={cap} {...line} /><path d="M20 46h60v32q0 8-8 8H28q-8 0-8-8z" fill={body} {...line} /></>
    case 'stick': return <><rect x="37" y="12" width="26" height="30" rx="4" fill={cap} {...line} /><rect x="35" y="42" width="30" height="46" rx="4" fill={body} {...line} /></>
    case 'bar': return <><path d="M14 38l8-9h64l-8 9z" fill={cap} {...line} /><path d="M78 38l8-9v34l-8 10z" fill={body} {...line} /><path d="M78 38l8-9v34l-8 10z" fill="#0b2747" fillOpacity="0.18" /><rect x="14" y="38" width="64" height="35" fill={body} {...line} /></>
    case 'sachet': return <><path d="M22 14h56v74H22z" fill={body} {...line} /><path d="M22 14h56v6H22zM22 82h56v6H22z" fill={cap} fillOpacity="0.75" /></>
    case 'pack': return <><path d="M18 24q32-7 64 0l4 8v44q0 9-9 9H23q-9 0-9-9V32z" fill={body} {...line} /><path d="M18 24q32-7 64 0l3 6q-35-6-70 0z" fill={cap} /></>
    case 'box': return <><path d="M20 24l7-9h60l-7 9z" fill={cap} {...line} /><path d="M80 24l7-9v62l-7 9z" fill={body} {...line} /><path d="M80 24l7-9v62l-7 9z" fill="#0b2747" fillOpacity="0.18" /><rect x="20" y="24" width="60" height="62" fill={body} {...line} /></>
    default: return <><path d="M25 10h50v4l-5 58q0 2-2 2H32q-2 0-2-2l-5-58z" fill={body} {...line} /><path d="M25 10h50v4H25z" fill="#ffffff" fillOpacity="0.35" /><rect x="35" y="74" width="30" height="14" rx="2.5" fill={cap} {...line} /></>
  }
}

/** Only the pack, without a name. Also used in the round categories on the home page. */
export function PackDrawing({ product, className }: { product: Art; className: string }) {
  const shape = packShape(product)
  const { body, cap } = tone(product)
  const id = `shine-${shape}`
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <defs><linearGradient id={id}><stop offset="0" stopColor="#0b2747" stopOpacity="0.22" /><stop offset="0.24" stopColor="#fff" stopOpacity="0.34" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#0b2747" stopOpacity="0.24" /></linearGradient></defs>
      <ellipse cx="50" cy="88" rx="36" ry="3.6" fill="#0b2747" fillOpacity="0.16" />
      <Pack shape={shape} body={body} cap={cap} />
      <g style={{ mixBlendMode: 'soft-light' }}><Pack shape={shape} body={`url(#${id})`} cap={`url(#${id})`} /></g>
    </svg>
  )
}

/**
 * Shown when a product has no photo: a drawn pack of the right kind with the product's own name on it.
 * It always says "Drawing", so nobody takes it for the real pack.
 */
export default function ProductCardArt({ product, large = false }: { product: Art; large?: boolean }) {
  const shape = packShape(product)
  const { ink } = tone(product)
  const [left, top, width, height] = LABEL[shape]
  const name = product.name.replace(/\s*\([^)]*\)\s*$/, '')
  return (
    <div className="relative aspect-square size-full overflow-hidden bg-gradient-to-b from-white to-secondary" style={{ containerType: 'inline-size' }}>
      <PackDrawing product={product} className="absolute inset-0 size-full" />
      <span className="absolute flex flex-col items-center justify-center gap-[1cqw] overflow-hidden text-center leading-[1.15]" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, color: ink }}>
        <span className="line-clamp-5 w-full font-display text-[5.4cqw] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{name}</span>
      </span>
      <span className={`absolute bottom-[2.5%] left-0 w-full text-center text-muted-foreground ${large ? 'text-sm' : 'text-[11px]'}`}>{large ? 'Drawing, not the real pack. Message us for a photo.' : 'Drawing'}</span>
    </div>
  )
}