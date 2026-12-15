'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'

import { CONCERNS, SKIN_TYPES, type RoutineChoice } from '@/lib/routine'

export const ASK_GLOWMAYA = 'glowmaya:ask'
export type GlowMayaRequest = { text: string; routine?: RoutineChoice }

const BUDGETS = [['Under Rs. 1,500', 1500], ['Under Rs. 3,000', 3000], ['Any budget', null]] as const

function Choices<T extends string>({ title, options, value, onChange }: { title: string; options: readonly T[]; value: T | ""; onChange: (value: T) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{title}</legend>
      <div className="mt-2.5 flex flex-wrap gap-2">{options.map((option) => <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)} className="chip">{option}</button>)}</div>
    </fieldset>
  )
}

/** Three quick choices that start a useful conversation with the GlowMaya assistant. */
export default function RoutineFinder() {
  const [skin, setSkin] = useState<RoutineChoice['skin'] | ''>('')
  const [concern, setConcern] = useState<RoutineChoice['concern'] | ''>('')
  const [budget, setBudget] = useState<string>(BUDGETS[2][0])

  const ask = () => {
    if (!skin || !concern) return
    const limit = BUDGETS.find(([label]) => label === budget)?.[1] ?? null
    const skinText = skin === 'Not sure' ? 'I am not sure about my skin type.' : `I have ${skin.toLowerCase()} skin.`
    const text = `Help me build a skincare routine. ${skinText} My main concern is ${concern.toLowerCase()}.${limit ? ` Each product under ${limit}.` : ''}`
    window.dispatchEvent(new CustomEvent(ASK_GLOWMAYA, { detail: { text, routine: { skin, concern, budget: limit } } satisfies GlowMayaRequest }))
  }

  return (
    <div className="panel mt-10 max-w-3xl space-y-7 sm:p-8">
      <Choices title="My skin is" options={SKIN_TYPES} value={skin} onChange={setSkin} />
      <Choices title="I want help with" options={CONCERNS} value={concern} onChange={setConcern} />
      <Choices title="Price for each product" options={BUDGETS.map(([label]) => label)} value={budget} onChange={setBudget} />
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={ask} disabled={!skin || !concern} className="btn btn-glow px-7"><Sparkles className="size-4" aria-hidden="true" />Show my routine</button>
        {(!skin || !concern) && <p className="text-sm text-muted-foreground">Choose your skin type and one concern first.</p>}
      </div>
      <p className="border-t border-border pt-5 text-sm leading-relaxed text-muted-foreground">This is general guidance, not a diagnosis. For a skin problem that does not heal, see a dermatologist.</p>
    </div>
  )
}
