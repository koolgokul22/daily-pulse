const LINES = Array.from({ length: 30 }, (_, index) => {
  const y = 10 + index * 5.4
  return {
    path: `M -30 ${y + 102} C 125 ${y - 90}, 180 ${y + 65}, 270 ${y - 22} S 440 ${y - 60}, 550 ${y + 2}`,
    opacity: 0.09 + index * 0.009,
  }
})

/** The pulse drawn as a field of waves. Decoration only. */
export function BriefingArt() {
  return (
    <svg
      className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[65%] opacity-15 [mask-image:linear-gradient(90deg,transparent,#000_38%)] md:w-[44%] md:opacity-55"
      viewBox="0 0 520 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {LINES.map((line) => (
        <path
          key={line.path}
          d={line.path}
          fill="none"
          stroke="#8ce5bb"
          strokeWidth="0.7"
          opacity={line.opacity}
        />
      ))}
    </svg>
  )
}
