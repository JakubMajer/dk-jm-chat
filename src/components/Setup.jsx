import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { createGitHub } from '../github.js'
import { DEFAULT_REPO } from '../config.js'
import { createProfile, deleteProfile, loadProfiles } from '../profiles.js'

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new'

function TokenStep({ initial, onNext, onCancel }) {
  const [token, setToken] = useState(initial?.token ?? '')
  const [repo, setRepo] = useState(initial?.repo ?? DEFAULT_REPO)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const next = { token: token.trim(), repo: repo.trim() }
    try {
      const info = await createGitHub(next).getRepo()
      if (!info.private) {
        throw new Error(`Repozitář ${next.repo} je veřejný – zprávy by viděl kdokoli. Přepni ho na soukromý.`)
      }
      onNext(next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="card-logo" />
      <h1>DK & JM</h1>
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
      <button className="btn" disabled={busy}>{busy ? 'Ověřuji…' : 'Pokračovat'}</button>
      {onCancel && (
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Zpět do chatu</button>
      )}
    </form>
  )
}

/** A person row with an inline two-step delete. */
export function PersonRow({ name, onPick, onDelete }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await onDelete()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  if (confirming) {
    return (
      <div className="person confirm">
        <span>Smazat profil <b>{name}</b>?</span>
        <div className="person-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)} disabled={busy}>Ne</button>
          <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy}>{busy ? 'Mažu…' : 'Smazat'}</button>
        </div>
        {error && <p className="error small">{error}</p>}
      </div>
    )
  }

  return (
    <div className="person">
      {onPick ? (
        <button type="button" className="btn btn-ghost person-main" onClick={onPick}>Jsem {name}</button>
      ) : (
        <span className="person-main person-label">{name}</span>
      )}
      <button type="button" className="icon-btn" onClick={() => setConfirming(true)} aria-label={`Smazat profil ${name}`}>
        <Trash2 size={20} strokeWidth={1.75} />
      </button>
    </div>
  )
}

function WhoStep({ access, suggestedName, onDone, onBack }) {
  const [people, setPeople] = useState(null)
  const [name, setName] = useState(suggestedName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const gh = createGitHub(access)

  useEffect(() => {
    loadProfiles(createGitHub(access)).then(setPeople, (err) => setError(err.message))
  }, [access])

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { id } = await createProfile(gh, name.trim())
      onDone({ profileId: id, name: name.trim() })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const existing = people ? Object.entries(people) : []

  return (
    <form className="card" onSubmit={create}>
      <h1>Kdo jsi?</h1>
      {people === null && !error && <div className="spinner" />}
      {existing.length > 0 && (
        <div className="who-list">
          {existing.map(([id, p]) => (
            <PersonRow
              key={id}
              name={p.name}
              onPick={() => onDone({ profileId: id, name: p.name })}
              onDelete={async () => setPeople(await deleteProfile(gh, id))}
            />
          ))}
        </div>
      )}
      {people !== null && (
        <>
          <p className="muted">{existing.length ? 'Nebo jsi tu poprvé?' : 'Jak ti říkat? Tohle jméno uvidí druhý u tvých zpráv.'}</p>
          <label>
            Jméno
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required />
          </label>
          <button className="btn" disabled={busy || !name.trim()}>{busy ? 'Ukládám…' : 'Pokračovat'}</button>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <button type="button" className="btn btn-ghost" onClick={onBack}>Zpět</button>
    </form>
  )
}

/** First-run flow: token → who are you. Also used to change the token later. */
export default function Setup({ initial, onDone, onCancel }) {
  const [access, setAccess] = useState(() =>
    initial?.token && !initial.profileId ? { token: initial.token, repo: initial.repo } : null,
  )

  return (
    <div className="centered">
      {!access ? (
        <TokenStep
          initial={initial}
          onCancel={onCancel}
          onNext={(next) => {
            const sameRepo = initial?.profileId && initial.repo === next.repo
            if (sameRepo) onDone({ ...initial, ...next })
            else setAccess(next)
          }}
        />
      ) : (
        <WhoStep
          access={access}
          suggestedName={initial?.name}
          onBack={() => setAccess(null)}
          onDone={(who) => onDone({ ...access, ...who })}
        />
      )}
    </div>
  )
}
