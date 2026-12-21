import { useEffect, useState } from 'react'
import { useMotionValueEvent, useReducedMotion, useSpring, useTransform } from 'motion/react'

// Adapted from Motion Primitives' Animated Number (MIT, ibelick).
// See docs/third-party-notices.md. Only the finish route imports Motion.
export function AnimatedNumber({
  value,
  format = String,
}: {
  value: number
  format?: (count: number) => string
}) {
  const reduced = useReducedMotion()
  const spring = useSpring(0, { stiffness: 85, damping: 20 })
  const rounded = useTransform(spring, Math.round)
  const [display, setDisplay] = useState(0)
  useMotionValueEvent(rounded, 'change', setDisplay)

  useEffect(() => {
    if (!reduced) spring.set(value)
  }, [spring, value, reduced])

  // Reserve space for both plural and singular labels as the count changes.
  return (
    <span
      className="tnum inline-grid after:invisible after:col-start-1 after:row-start-1 after:content-[attr(data-width)]"
      data-width={format(value).length >= format(0).length ? format(value) : format(0)}
    >
      <span className="col-start-1 row-start-1">{format(reduced ? value : display)}</span>
    </span>
  )
}
