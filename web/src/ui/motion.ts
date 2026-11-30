export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Animates an element from a previous screen rectangle to where it is now. */
export function flipFrom(el: HTMLElement, from: DOMRect) {
  if (reducedMotion()) return
  const to = el.getBoundingClientRect()
  if (!to.width || !to.height) return
  el.animate(
    [
      {
        transformOrigin: 'top left',
        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
      },
      { transformOrigin: 'top left', transform: 'none' },
    ],
    { duration: 420, easing: 'cubic-bezier(0.7, 0, 0.2, 1)' },
  )
}
