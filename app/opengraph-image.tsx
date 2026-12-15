import { ImageResponse } from 'next/og'

export const alt = 'MedGlow Pharmacy — trusted care for skin, baby and wellbeing'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px', background: '#0f172a', color: '#f8fafc', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
        <div style={{ display: 'flex', width: '54px', height: '54px', borderRadius: '16px', alignItems: 'center', justifyContent: 'center', background: '#fbbf24', color: '#0f172a', fontSize: '27px', fontWeight: 800 }}>M</div>
        <div style={{ display: 'flex', fontSize: '25px', fontWeight: 700 }}>MedGlow Pharmacy</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '940px' }}>
        <div style={{ display: 'flex', color: '#fbbf24', fontSize: '20px', fontWeight: 700, letterSpacing: '5px', textTransform: 'uppercase' }}>Dadhikot · Suryabinayak</div>
        <div style={{ display: 'flex', marginTop: '20px', fontSize: '66px', lineHeight: 1.08, fontWeight: 750, letterSpacing: '-2px' }}>Trusted care for skin, baby and wellbeing</div>
      </div>
      <div style={{ display: 'flex', fontSize: '22px', color: '#cbd5e1' }}>Thoughtful pharmacy guidance · Trusted everyday essentials</div>
    </div>,
    { ...size },
  )
}
