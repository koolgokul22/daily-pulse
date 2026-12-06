import type { Task } from '../api'
import { dayKey } from './date'

export const doneCount = (task: Task) => task.subtasks.filter((item) => item.completed).length

export const openCount = (task: Task) => task.subtasks.length - doneCount(task)

export const completedOn = (task: Task, day: string) =>
  task.completed_at !== null && dayKey(task.completed_at) === day

/** Created or completed on the day. Matches the backend's list_for_date. */
export const touchedOn = (task: Task, day: string) =>
  dayKey(task.created_at) === day || completedOn(task, day)

/** Changes whenever any of the tasks changes, so generated text can be marked as out of date. */
export const revisionOf = (tasks: Task[]) =>
  tasks.map((task) => `${task.id}@${task.updated_at}`).join('|')

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
