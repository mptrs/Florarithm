/**
 * "Log activity for the plant on screen", asked from outside the plant page.
 *
 * The tab bar's centre button turns into Log on a plant page, but the sheet it
 * opens belongs to that page. Rather than lift the sheet's state into the
 * shell, the button raises this and the page that is showing answers it.
 *
 * A note closed before it was saved comes back the same way, from the toast
 * that says so. By then its page may be gone, so it waits here for it.
 */

import type { PreparedPhoto } from '~/data/photos'
import type { NoteEvent } from '~/data/types'
import { navigate, routes } from '~/lib/router'

/** A note as far as it was written. */
export type UnsavedNote = {
  plantCode: string
  text: string
  date: string
  photo: PreparedPhoto | null
  /** The entry being changed, or null for a new one. */
  editing: NoteEvent | null
}

type Listener = (note: UnsavedNote | null) => void

const listeners = new Set<Listener>()
let waiting: UnsavedNote | null = null

export function requestLog() {
  for (const listener of listeners) listener(null)
}

/** Back to the plant it is about, with the note open where it was left. */
export function keepWriting(note: UnsavedNote) {
  waiting = note
  navigate(routes.plant(note.plantCode))
  for (const listener of listeners) listener(note)
}

/** The note waiting for this plant's page, once. */
export function takeUnsavedNote(plantCode: string): UnsavedNote | null {
  if (waiting?.plantCode !== plantCode) return null
  const note = waiting
  waiting = null
  return note
}

export function onLogRequest(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
