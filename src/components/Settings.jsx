import { useState } from 'react'
import { renameProfile } from '../profiles.js'

export default function Settings({ gh, me, name: currentName, onRenamed, onChangeToken, onLogout, onClose }) {
  const [name, setName] = useState(currentName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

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

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Nastavení</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Zavřít">✕</button>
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
          <p className="muted small">
            Zprávu smažeš tak, že ji podržíš prstem (na počítači pravé tlačítko myši).
          </p>
          <button className="btn btn-ghost" onClick={onChangeToken}>Změnit token</button>
          <button className="btn btn-ghost danger" onClick={onLogout}>Odhlásit z tohoto zařízení</button>
        </div>
      </div>
    </div>
  )
}
