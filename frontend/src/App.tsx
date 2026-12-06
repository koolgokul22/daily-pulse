import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig } from 'motion/react'
import {
  ChevronsUpDown,
  Copy,
  PenLine,
  RotateCw,
  SquareTerminal,
  TrendingUp,
} from 'lucide-react'
import { api, type Task } from './api'
import { BriefingPanel } from './components/BriefingPanel'
import { CommandPalette, type PaletteAction } from './components/CommandPalette'
import { Header } from './components/Header'
import { ProgressPanel } from './components/ProgressPanel'
import { MIN_TASKS_FOR_INSIGHTS, ReviewPanel } from './components/ReviewPanel'
import { TaskWorkspace } from './components/TaskWorkspace'
import { Toaster } from './components/Toaster'
import { useBriefing } from './hooks/useBriefing'
import { useGeneratedText } from './hooks/useGeneratedText'
import { useNow } from './hooks/useNow'
import { useTasks } from './hooks/useTasks'
import { useToasts } from './hooks/useToasts'
import { celebrate } from './lib/confetti'
import { dayKey, greeting, longDate } from './lib/date'
import { completedOn, plural, revisionOf, touchedOn } from './lib/tasks'

const fetchStandup = () => api.getStandup().then((result) => result.standup)
const fetchInsights = () => api.getInsights().then((result) => result.insights)

const icon = 'size-4'

function reveal(id: string) {
  // Waits a frame so a newly shown section exists before scrolling to it.
  requestAnimationFrame(() =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
  )
}

export default function App() {
  const now = useNow()
  const today = dayKey(now)
  const { toasts, notify, dismiss } = useToasts()
  const inputRef = useRef<HTMLInputElement>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [completedOpen, setCompletedOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const onFinished = useCallback(
    (task: Task, allDone: boolean) => {
      // The ring is still in place here, so the burst starts from it.
      celebrate(document.querySelector(`[data-ring="${CSS.escape(task.id)}"]`), allDone)
      notify(allDone ? 'All tasks complete' : 'Task completed')
    },
    [notify],
  )

  const store = useTasks(onFinished)
  const briefing = useBriefing(today)

  const { activeTasks, openTasks, completedToday, todays } = useMemo(() => {
    const active = store.tasks.filter((task) => !task.completed || store.finishing.has(task.id))
    return {
      activeTasks: active,
      openTasks: store.tasks.filter((task) => !task.completed),
      completedToday: store.tasks
        .filter((task) => completedOn(task, today) && !store.finishing.has(task.id))
        .sort((a, b) => Date.parse(b.completed_at ?? '') - Date.parse(a.completed_at ?? '')),
      todays: store.tasks.filter((task) => touchedOn(task, today)),
    }
  }, [store.tasks, store.finishing, today])

  // Counts a completion at once, even while its row is still on screen. Oldest first.
  const allCompletedToday = store.tasks
    .filter((task) => completedOn(task, today))
    .sort((a, b) => Date.parse(a.completed_at ?? '') - Date.parse(b.completed_at ?? ''))
  const ready = store.status === 'ready'
  const standupReady = ready && allCompletedToday.length > 0
  const insightsReady = ready && todays.length >= MIN_TASKS_FOR_INSIGHTS

  // The day is part of the revision, so yesterday's text is marked as out of date.
  const revision = `${today}|${revisionOf(store.tasks)}`
  const standup = useGeneratedText(fetchStandup, revision)
  const insights = useGeneratedText(fetchInsights, revision)

  // Reload once the date changes, in case the app was left open overnight.
  const loadedDay = useRef(today)
  const { refresh } = store
  useEffect(() => {
    if (loadedDay.current === today) return
    loadedDay.current = today
    refresh().catch(() => undefined)
  }, [today, refresh])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      if (document.querySelector('[role="alertdialog"]')) return
      setPaletteOpen((open) => !open)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const refreshBriefing = async () => {
    const result = await briefing.refresh()
    if (result.kind === 'updated') notify('Briefing updated')
    else if (result.kind === 'failed') notify(`Briefing not refreshed. ${result.message}`, 'error')
    else notify("This is today's briefing. A new one arrives tomorrow.", 'info')
  }

  const generateStandup = async () => {
    reveal('standup')
    setCopied(false)
    await standup.generate()
    reveal('standup')
  }

  const getInsights = async () => {
    reveal('insights')
    await insights.generate()
    reveal('insights')
  }

  const copyStandup = async () => {
    if (standup.text === null) return
    try {
      await navigator.clipboard.writeText(standup.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
      notify('Standup copied')
    } catch {
      notify("Couldn't copy. Select the text and copy it yourself.", 'error')
    }
  }

  const focusComposer = () => {
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const addFromPalette = async (title: string) => {
    focusComposer()
    const task = await store.addTask(title)
    if (task?.subtasks.length === 0) {
      notify("Task saved without steps. The AI couldn't break it down.", 'info')
    }
  }

  const actions: PaletteAction[] = [
    {
      id: 'focus',
      label: 'Add a new task',
      keywords: ['focus', 'input', 'create'],
      icon: <PenLine className={icon} />,
      run: focusComposer,
    },
    {
      id: 'refresh',
      label: 'Refresh briefing',
      keywords: ['reload', 'quote'],
      icon: <RotateCw className={icon} />,
      run: () => void refreshBriefing(),
    },
    ...(ready
      ? [
          {
            id: 'completed',
            label: completedOpen ? 'Hide completed tasks' : 'Show completed tasks',
            keywords: ['toggle', 'done'],
            icon: <ChevronsUpDown className={icon} />,
            run: () => {
              setCompletedOpen((open) => !open)
              reveal('completed-today')
            },
          },
        ]
      : []),
    ...(standupReady
      ? [
          {
            id: 'standup',
            label: 'Generate standup',
            icon: <SquareTerminal className={icon} />,
            run: () => void generateStandup(),
          },
        ]
      : []),
    ...(standupReady && standup.text !== null
      ? [
          {
            id: 'copy',
            label: 'Copy standup',
            keywords: ['clipboard'],
            icon: <Copy className={icon} />,
            run: () => void copyStandup(),
          },
        ]
      : []),
    ...(insightsReady
      ? [
          {
            id: 'insights',
            label: 'Get insights',
            keywords: ['patterns'],
            icon: <TrendingUp className={icon} />,
            run: () => void getInsights(),
          },
        ]
      : []),
  ]

  let summary = "Here's what's on your agenda today."
  if (ready) {
    if (openTasks.length > 0) summary = `You have ${plural(openTasks.length, 'open task')}.`
    else if (allCompletedToday.length > 0) summary = 'Everything on your list is done.'
    else summary = 'Your list is clear. Add your first task below.'
  }

  return (
    <MotionConfig reducedMotion="user">
      <Header
        date={longDate(now)}
        refreshing={briefing.loading}
        onOpenPalette={() => setPaletteOpen(true)}
        onRefresh={() => void refreshBriefing()}
      />

      <main className="mx-auto max-w-[1250px] px-3.5 pt-6 pb-10 sm:px-8 sm:pt-8">
        <div className="mb-5 px-0.5 sm:mb-6">
          <p className="mb-1.5 text-xs text-muted md:hidden">{longDate(now)}</p>
          <h1 className="text-[36px] leading-[1.12] font-light tracking-[-0.045em] sm:text-[46px]">
            {greeting(now)}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{summary}</p>
        </div>

        <BriefingPanel
          briefing={briefing.briefing}
          loading={briefing.loading}
          error={briefing.error}
          onRetry={() => void briefing.refresh()}
        />

        <div className="mt-4 grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_350px]">
          <TaskWorkspace
            store={store}
            activeTasks={activeTasks}
            completedToday={completedToday}
            completedOpen={completedOpen}
            onToggleCompleted={() => setCompletedOpen((open) => !open)}
            inputRef={inputRef}
            notify={notify}
          />
          <aside
            className="grid min-w-0 items-start gap-3.5 md:max-lg:grid-cols-2"
            aria-label="Progress and daily review"
          >
            <ProgressPanel
              completedToday={allCompletedToday}
              openTasks={openTasks}
              status={store.status}
            />
            <ReviewPanel
              standupReady={standupReady}
              insightsReady={insightsReady}
              tasksToday={todays.length}
              standup={standup}
              insights={insights}
              copied={copied}
              onStandup={() => void generateStandup()}
              onCopy={() => void copyStandup()}
              onInsights={() => void getInsights()}
            />
          </aside>
        </div>
      </main>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        actions={actions}
        canAdd={ready}
        onAdd={(title) => void addFromPalette(title)}
      />
      <Toaster toasts={toasts} onDismiss={dismiss} />
    </MotionConfig>
  )
}
