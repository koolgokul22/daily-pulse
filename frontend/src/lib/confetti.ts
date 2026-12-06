import confetti from 'canvas-confetti'

const COLORS = ['#a3e4c3', '#71d9aa', '#eef3f0', '#aeb6b9', '#6fa88e']

/** A small burst from the completion control. A larger one when nothing is left open. */
export function celebrate(origin: Element | null, allDone: boolean): void {
  const rect = origin?.getBoundingClientRect()
  void confetti({
    particleCount: allDone ? 110 : 32,
    spread: allDone ? 100 : 58,
    startVelocity: allDone ? 34 : 19,
    gravity: 1.15,
    ticks: allDone ? 140 : 80,
    scalar: allDone ? 0.8 : 0.62,
    colors: COLORS,
    origin: rect
      ? {
          x: (rect.left + rect.width / 2) / window.innerWidth,
          y: (rect.top + rect.height / 2) / window.innerHeight,
        }
      : { x: 0.5, y: 0.6 },
    zIndex: 80,
    disableForReducedMotion: true,
  })
}
