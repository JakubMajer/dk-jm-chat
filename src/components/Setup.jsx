import { useState } from 'react'
import { createGitHub } from '../github.js'
import { DEFAULT_REPO } from '../config.js'

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new'

export default function Setup({ initial, onDone, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [token, setToken] = useState(initial?.token ?? '')
  const [repo, setRepo] = useState(initial?.repo ?? DEFAULT_REPO)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const settings = { name: name.trim(), token: token.trim(), repo: repo.trim() }
    try {
      const info = await createGitHub(settings).getRepo()
      if (!info.private) {
        throw new Error(`Repozitář ${settings.repo} je veřejný – zprávy by viděl kdokoli. Přepni ho na soukromý.`)
      }
      onDone(settings)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="centered">
      <form className="card" onSubmit={submit}>
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="card-logo" />
        <h1>DK & JM</h1>
        <label>
          Tvoje jméno
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required />
          <small>Uvidí ho ten druhý u tvých zpráv.</small>
        </label>
        <label>
          GitHub token
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="github_pat_…"
            required
          />
          <small>
            Vytvoř ho na <a href={TOKEN_URL} target="_blank" rel="noreferrer">github.com/settings/personal-access-tokens</a>:
            přístup jen k repozitáři <b>{repo || DEFAULT_REPO}</b>, oprávnění <b>Contents: Read and write</b>.
            Token zůstane jen v tomhle zařízení.
          </small>
        </label>
        <details>
          <summary className="muted">Pokročilé</summary>
          <label>
            Repozitář se zprávami
            <input value={repo} onChange={(e) => setRepo(e.target.value)} required />
          </label>
        </details>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Ověřuji…' : 'Uložit a pokračovat'}</button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Zpět do chatu</button>
        )}
      </form>
    </div>
  )
}
