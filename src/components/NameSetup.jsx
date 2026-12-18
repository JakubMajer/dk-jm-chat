import { useState } from 'react'
import { supabase } from '../supabase.js'

export default function NameSetup({ userId, onDone }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await supabase
      .from('profiles')
      .insert({ id: userId, name: name.trim() })
      .select('id, name')
      .single()
    setBusy(false)
    if (error) setError(error.message)
    else onDone(data)
  }

  return (
    <div className="centered">
      <form className="card" onSubmit={submit}>
        <h1>Jak ti říkat?</h1>
        <p className="muted">Tohle jméno uvidí druhý u tvých zpráv.</p>
        <label>
          Jméno
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy || !name.trim()}>Pokračovat</button>
      </form>
    </div>
  )
}
