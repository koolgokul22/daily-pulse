import { useState, type FormEvent, type Ref } from 'react'
import { Plus } from 'lucide-react'

const MAX_TITLE_LENGTH = 200

interface Props {
  inputRef: Ref<HTMLInputElement>
  disabled: boolean
  onAdd: (title: string) => void
}

export function TaskComposer({ inputRef, disabled, onAdd }: Props) {
  const [title, setTitle] = useState('')
  const trimmed = title.trim()
  const remaining = MAX_TITLE_LENGTH - title.length

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!trimmed || disabled) return
    onAdd(trimmed)
    setTitle('')
  }

  return (
    <form onSubmit={submit} className="composer flex min-h-12 items-center gap-2.5 py-1.5 pr-1.5 pl-3">
      <Plus className="size-4 flex-none text-muted" aria-hidden="true" />
      <input
        ref={inputRef}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={MAX_TITLE_LENGTH}
        placeholder="What needs to get done?"
        aria-label="New task title"
        autoComplete="off"
        enterKeyHint="done"
        className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted max-sm:text-base"
      />
      {remaining <= 40 && (
        <span className="font-mono text-[11px] text-muted tabular-nums" aria-live="polite">
          {remaining}
          <span className="sr-only"> characters left</span>
        </span>
      )}
      <button type="submit" className="btn btn-primary" disabled={!trimmed || disabled}>
        Add task
        <kbd className="kbd max-sm:hidden" aria-hidden="true">
          ↵
        </kbd>
      </button>
    </form>
  )
}
