// A small external store (subscribe / getState / setState), so the worker
// bridge can listen outside React.
import { useSyncExternalStore } from 'react'

export function createStore<T extends object>(initial: T) {
  let state = initial
  const listeners = new Set<(next: T, prev: T) => void>()
  const getState = () => state
  const setState = (patch: Partial<T>) => {
    const keys = Object.keys(patch) as (keyof T)[]
    if (keys.every((k) => Object.is(state[k], patch[k]))) return
    const prev = state
    state = { ...state, ...patch }
    listeners.forEach((l) => l(state, prev))
  }
  const subscribe = (listener: (next: T, prev: T) => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }
  function use<S>(select: (s: T) => S): S {
    return useSyncExternalStore(subscribe, () => select(state))
  }
  return { getState, setState, subscribe, use }
}
