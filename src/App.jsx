import { useMemo, useState } from 'react'
import { clearSettings, loadSettings, saveSettings } from './config.js'
import { createGitHub } from './github.js'
import Setup from './components/Setup.jsx'
import Chat from './components/Chat.jsx'

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [changingToken, setChangingToken] = useState(false)

  const gh = useMemo(
    () => (settings ? createGitHub({ token: settings.token, repo: settings.repo }) : null),
    [settings?.token, settings?.repo],
  )

  const update = (s) => {
    saveSettings(s)
    setSettings(s)
  }

  if (!settings?.profileId || changingToken) {
    return (
      <Setup
        initial={settings}
        onCancel={settings?.profileId ? () => setChangingToken(false) : null}
        onDone={(s) => {
          update(s)
          setChangingToken(false)
        }}
      />
    )
  }

  return (
    <Chat
      key={`${settings.repo}|${settings.token}|${settings.profileId}`}
      gh={gh}
      me={{ id: settings.profileId, name: settings.name }}
      onNameChange={(name) => update({ ...settings, name })}
      onProfileMissing={() => update({ token: settings.token, repo: settings.repo, name: settings.name })}
      onChangeToken={() => setChangingToken(true)}
      onLogout={() => {
        clearSettings()
        setSettings(null)
      }}
    />
  )
}
