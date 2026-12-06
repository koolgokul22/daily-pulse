import { useRef, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Command } from 'cmdk'
import { CornerDownLeft, Plus, Search } from 'lucide-react'

export interface PaletteAction {
  id: string
  label: string
  icon: ReactNode
  keywords?: string[]
  run: () => void
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  actions: PaletteAction[]
  canAdd: boolean
  onAdd: (title: string) => void
}

export function CommandPalette({ open, onOpenChange, actions, canAdd, onAdd }: Props) {
  const [search, setSearch] = useState('')
  // Runs once the palette has closed, so an action can move focus without it being taken back.
  const queued = useRef<(() => void) | null>(null)
  const title = search.trim().slice(0, 200)

  const choose = (action: () => void) => {
    queued.current = action
    onOpenChange(false)
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setSearch('')
        onOpenChange(next)
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="dialog top-[14vh] max-w-[560px] overflow-hidden"
          aria-describedby={undefined}
          onOpenAutoFocus={() => setSearch('')}
          onCloseAutoFocus={(event) => {
            const action = queued.current
            queued.current = null
            if (!action) return
            event.preventDefault()
            action()
          }}
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Command label="Command palette" loop>
            <div className="flex items-center gap-3 border-b border-line-strong px-4">
              <Search className="size-[18px] flex-none text-muted" aria-hidden="true" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder="Search actions, or type a new task…"
                className="h-14 min-w-0 flex-1 bg-transparent font-mono text-[13.5px] text-ink outline-none placeholder:text-muted focus-visible:outline-none max-sm:text-base"
              />
              <kbd className="kbd">Esc</kbd>
            </div>
            <Command.List className="max-h-[min(360px,50vh)] overflow-y-auto p-1.5">
              <Command.Group heading="Actions">
                {actions.map((action) => (
                  <Command.Item
                    key={action.id}
                    value={action.label}
                    keywords={action.keywords}
                    onSelect={() => choose(action.run)}
                    className="command-item"
                  >
                    <span className="text-muted" aria-hidden="true">
                      {action.icon}
                    </span>
                    {action.label}
                  </Command.Item>
                ))}
              </Command.Group>
              {canAdd && title && (
                <Command.Group heading="New task" forceMount>
                  <Command.Item
                    forceMount
                    value="create-new-task"
                    onSelect={() => choose(() => onAdd(title))}
                    className="command-item"
                  >
                    <Plus className="size-4 flex-none text-mint" aria-hidden="true" />
                    <span className="min-w-0 truncate">Add task “{title}”</span>
                  </Command.Item>
                </Command.Group>
              )}
              {!canAdd && (
                <Command.Empty className="px-3 py-7 text-center text-[13px] text-muted">
                  No matching actions.
                </Command.Empty>
              )}
            </Command.List>
            <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <kbd className="kbd">↑</kbd>
                <kbd className="kbd">↓</kbd> Move
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="kbd">
                  <CornerDownLeft className="inline size-2.5" aria-label="Enter" />
                </kbd>
                Run
              </span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
