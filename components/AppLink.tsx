'use client'

import NextLink from 'next/link'
import { useState, type ComponentProps } from 'react'

/**
 * A link that loads the next page ahead only when a visitor points at it or touches it.
 * Next.js normally does this for every link on the screen, about 90 extra requests for one visit to the home page.
 */
export default function Link({ prefetch, onPointerEnter, onFocus, ...props }: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false)
  return (
    <NextLink
      {...props}
      prefetch={near && prefetch !== false ? prefetch ?? null : false}
      onPointerEnter={(event) => { setNear(true); onPointerEnter?.(event) }}
      onFocus={(event) => { setNear(true); onFocus?.(event) }}
    />
  )
}