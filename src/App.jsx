import { useMemo, useState } from 'react'
import { clearSettings, loadSettings, saveSettings } from './config.js'
import { createGitHub } from './github.js'
import Setup from './components/Setup.jsx'
import Chat from './components/Chat.jsx'

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [editing, setEditing] = useState(false)

  const gh = useMemo(() => (settings ? createGitHub(settings) : null), [settings])

  if (!settings || editing) {
    return (
      <Setup
        initial={settings}
        onCancel={settings ? () => setEditing(false) : null}
        onDone={(s) => {
          saveSettings(s)
          setSettings(s)
          setEditing(false)
        }}
      />
    )
  }

  return (
    <Chat
      key={`${settings.repo}|${settings.token}`}
      gh={gh}
      me={settings.name}
      onSettings={() => setEditing(true)}
      onLogout={() => {
        clearSettings()
        setSettings(null)
      }}
    />
  )
}
