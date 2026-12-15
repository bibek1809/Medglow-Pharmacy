import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const alt = 'MedGlow Pharmacy, skin care and baby care in Dadhikot, Bhaktapur'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpenGraphImage() {
  const logo = `data:image/png;base64,${(await readFile(join(process.cwd(), 'public/icon-512.png'))).toString('base64')}`
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px', background: '#46575e', color: '#ffffff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
        <img src={logo} width={104} height={104} style={{ borderRadius: '22px' }} alt="" />
        <div style={{ display: 'flex', fontSize: '42px', fontWeight: 700 }}>MedGlow Pharmacy</div>
      </div>
      <div style={{ display: 'flex', fontSize: '70px', lineHeight: 1.1, fontWeight: 700, letterSpacing: '-2px', maxWidth: '980px' }}>Skin care and baby care you can trust, in Bhaktapur</div>
      <div style={{ display: 'flex', fontSize: '28px', color: '#f3dcab' }}>Order on WhatsApp: +977 976-3259854</div>
    </div>,
    { ...size },
  )
}
