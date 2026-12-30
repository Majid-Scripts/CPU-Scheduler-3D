'use client'

import { createContext, useContext, useSyncExternalStore } from 'react'

export interface PlaybackSnapshot {
  time: number
  duration: number
  playing: boolean
  speed: number
}

type Listener = () => void

export class PlaybackStore {
  snapshot: PlaybackSnapshot = { time: 0, duration: 0, playing: false, speed: 2.85 }
  private listeners = new Set<Listener>()
  private raf = 0
  private last = 0

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(patch: Partial<PlaybackSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((l) => l())
  }

  load(duration: number, autoplay: boolean) {
    this.stopLoop()
    this.set({ duration, time: 0, playing: false })
    if (autoplay && duration > 0) this.play()
  }

  play = () => {
    if (this.snapshot.duration <= 0) return
    if (this.snapshot.time >= this.snapshot.duration) this.set({ time: 0 })
    this.set({ playing: true })
    this.last = performance.now()
    this.stopLoop()
    this.raf = requestAnimationFrame(this.tick)
  }

  pause = () => {
    this.stopLoop()
    this.set({ playing: false })
  }

  restart = () => {
    this.set({ time: 0 })
    this.play()
  }

  seek = (time: number) => {
    this.set({ time: Math.min(Math.max(0, time), this.snapshot.duration) })
  }

  setSpeed = (speed: number) => this.set({ speed })

  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.1)
    this.last = now
    const next = this.snapshot.time + dt * this.snapshot.speed
    if (next >= this.snapshot.duration) {
      // Land exactly on the completion time and stay there; Run/Resume restarts from 0.
      this.raf = 0
      this.set({ time: this.snapshot.duration, playing: false })
      return
    }
    this.set({ time: next })
    this.raf = requestAnimationFrame(this.tick)
  }

  private stopLoop() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  dispose() {
    this.stopLoop()
    this.listeners.clear()
  }
}

export const PlaybackContext = createContext<PlaybackStore | null>(null)

export function usePlaybackStore() {
  const store = useContext(PlaybackContext)
  if (!store) throw new Error('usePlaybackStore must be used within PlaybackContext')
  return store
}

/** Selector must return a primitive so components re-render only when the derived value changes. */
export function usePlayback<T extends string | number | boolean | null>(selector: (s: PlaybackSnapshot) => T): T {
  return useStoreSelector(usePlaybackStore(), selector)
}

export function useStoreSelector<T extends string | number | boolean | null>(
  store: PlaybackStore,
  selector: (s: PlaybackSnapshot) => T,
): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.snapshot),
    () => selector(store.snapshot),
  )
}
