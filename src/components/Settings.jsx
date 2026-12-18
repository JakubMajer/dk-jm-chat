import { useState } from 'react'
import { Moon, Smartphone, Sun, X } from 'lucide-react'
import { deleteProfile, renameProfile } from '../profiles.js'
import { useTheme } from '../theme.js'
import { PersonRow } from './Setup.jsx'

const THEMES = [
  { value: 'system', label: 'Podle telefonu', Icon: Smartphone },
  { value: 'light', label: 'Světlý', Icon: Sun },
  { value: 'dark', label: 'Tmavý', Icon: Moon },
]

export default function Settings({ gh, me, name: currentName, people, onPeopleChange, onRenamed, onChangeToken, onLogout, onClose }) {
  const [name, setName] = useState(currentName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const { pref, setPref } = useTheme()

  async function rename(e) {
    e.preventDefault()
    const next = name.trim()
    if (!next || next === currentName) return
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      onRenamed(await renameProfile(gh, me.id, next))
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const others = Object.entries(people).filter(([id]) => id !== me.id)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Nastavení</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Zavřít">
            <X size={22} strokeWidth={1.75} />
          </button>
        </div>

        <form className="sheet-section" onSubmit={rename}>
          <label>
            Tvoje jméno
            <input value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setSaved(false) }} required />
            <small>Změní se u všech tvých zpráv, i u starých.</small>
          </label>
          {error && <p className="error">{error}</p>}
          {saved && <p className="ok">Uloženo ✓</p>}
          <button className="btn" disabled={busy || !name.trim() || name.trim() === currentName}>
            {busy ? 'Ukládám…' : 'Uložit jméno'}
          </button>
        </form>

        <div className="sheet-section">
          <span className="section-label">Vzhled</span>
          <div className="segmented" role="radiogroup" aria-label="Vzhled">
            {THEMES.map(({ value, label, Icon }) => (
              <button
                key={value}
                role="radio"
                aria-checked={pref === value}
                className={pref === value ? 'active' : ''}
                onClick={() => setPref(value)}
              >
                <Icon size={18} strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {others.length > 0 && (
          <div className="sheet-section">
            <span className="section-label">Další lidé v chatu</span>
            {others.map(([id, p]) => (
              <PersonRow key={id} name={p.name} onDelete={async () => onPeopleChange(await deleteProfile(gh, id))} />
            ))}
          </div>
        )}

        <div className="sheet-section">
          <p className="muted small">Zprávu smažeš tak, že ji podržíš prstem (na počítači pravé tlačítko myši).</p>
          <button className="btn btn-ghost" onClick={onChangeToken}>Změnit token</button>
          <button className="btn btn-ghost danger" onClick={onLogout}>Odhlásit z tohoto zařízení</button>
        </div>
      </div>
    </div>
  )
}
