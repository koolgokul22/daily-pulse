import { RotateCw, Search } from 'lucide-react'

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

export function PulseMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path
        d="M2 14h5l3-6 4 12 4-12 3 6h5"
        stroke="var(--color-mint-strong)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

interface Props {
  date: string
  refreshing: boolean
  onOpenPalette: () => void
  onRefresh: () => void
}

export function Header({ date, refreshing, onOpenPalette, onRefresh }: Props) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#2a2d2f] bg-[#151718]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1250px] items-center gap-3 px-4 sm:h-16 sm:px-8">
        <div className="flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.035em]">
          <PulseMark className="size-6" />
          DailyPulse
        </div>
        <span className="ml-1 border-l border-line-strong pl-4 text-xs text-muted max-md:hidden">
          {date}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            className="btn !justify-start font-mono !text-xs !font-normal !text-muted max-sm:w-9 max-sm:!justify-center max-sm:!px-0 sm:min-w-[232px]"
            onClick={onOpenPalette}
            aria-label="Search commands"
            aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          >
            <Search className="size-3.5" aria-hidden="true" />
            <span className="max-sm:hidden">Search commands</span>
            <kbd className="kbd ml-auto max-sm:hidden">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <button
            type="button"
            className="btn max-sm:w-9 max-sm:!px-0"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh briefing"
          >
            <RotateCw
              className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="max-sm:hidden">Refresh briefing</span>
          </button>
        </div>
      </div>
    </header>
  )
}
