import { useEffect, useState } from 'react'

const KEY = 'dkjm-theme'
const COLORS = { light: '#ffffff', dark: '#000000' }
const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set()

/** 'system' follows the phone setting; 'light' / 'dark' override it. */
export function getThemePref() {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

export function effectiveTheme(pref = getThemePref()) {
  return pref === 'system' ? (media.matches ? 'dark' : 'light') : pref
}

export function applyTheme() {
  const pref = getThemePref()
  const theme = effectiveTheme(pref)
  const root = document.documentElement
  if (pref === 'system') delete root.dataset.theme
  else root.dataset.theme = pref
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', COLORS[theme]))
  listeners.forEach((fn) => fn())
}

export function setThemePref(pref) {
  if (pref === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, pref)
  applyTheme()
}

media.addEventListener('change', applyTheme)

export function useTheme() {
  const [, force] = useState(0)
  useEffect(() => {
    const fn = () => force((n) => n + 1)
    listeners.add(fn)
    return () => listeners.delete(fn)
  }, [])
  const pref = getThemePref()
  return { pref, theme: effectiveTheme(pref), setPref: setThemePref }
}
