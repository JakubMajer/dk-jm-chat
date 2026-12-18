const KEY = 'dkjm-settings'

export const DEFAULT_REPO = import.meta.env.VITE_DATA_REPO || 'JakubMajer/dk-jm-chat-data'
export const GIPHY_KEY = import.meta.env.VITE_GIPHY_KEY || ''

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    return s?.name && s?.token && s?.repo ? s : null
  } catch {
    return null
  }
}

export function saveSettings(settings) {
  localStorage.setItem(KEY, JSON.stringify(settings))
}

export function clearSettings() {
  localStorage.removeItem(KEY)
}
