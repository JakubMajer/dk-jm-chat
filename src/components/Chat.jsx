import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { blobToBase64 } from '../github.js'
import { prepareFile, seedMedia } from '../media.js'
import { commitMessage, deleteCommitMessage, mediaPath, messagePath, newMessage, parseCommit } from '../messages.js'
import { loadProfiles, resolveAuthor } from '../profiles.js'
import Composer from './Composer.jsx'
import Message from './Message.jsx'
import Settings from './Settings.jsx'

const FIRST_PAGE = 100
const POLL_PAGE = 50
const POLL_VISIBLE_MS = 5000
const POLL_HIDDEN_MS = 30000
const GROUP_GAP_MS = 5 * 60 * 1000
const TITLE = 'DK & JM'

const dayFmt = new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function dayLabel(date) {
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Dnes'
  if (date.toDateString() === yesterday.toDateString()) return 'Včera'
  return dayFmt.format(date)
}

const byTime = (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)

export default function Chat({ gh, me, onNameChange, onProfileMissing, onChangeToken, onLogout }) {
  const [messages, setMessages] = useState([])
  const [deleted, setDeleted] = useState(() => new Set())
  const [people, setPeople] = useState({})
  const [peopleLoaded, setPeopleLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [hasOlder, setHasOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [lightbox, setLightbox] = useState(null)
  const [selected, setSelected] = useState(null)
  const [showSettings, setShowSettings] = useState(false)

  const listRef = useRef(null)
  const stickRef = useRef(true)
  const prependRef = useRef(null)
  const knownShasRef = useRef(new Set())
  const oldestDateRef = useRef(null)
  const etagRef = useRef(null)
  const pollingRef = useRef(false)
  const readyRef = useRef(false)
  const unreadRef = useRef(0)

  const myName = people[me.id]?.name ?? me.name

  const refreshProfiles = useCallback(async () => {
    const p = await loadProfiles(gh)
    setPeople(p)
    setPeopleLoaded(true)
    return p
  }, [gh])

  // My profile was deleted (e.g. on another device) → back to "Kdo jsi?".
  useEffect(() => {
    if (peopleLoaded && !people[me.id]) onProfileMissing()
  }, [peopleLoaded, people, me.id, onProfileMissing])

  // Keep the cached name in settings in step with profiles.json (e.g. renamed on another device).
  useEffect(() => {
    const current = people[me.id]?.name
    if (current && current !== me.name) onNameChange(current)
  }, [people, me.id, me.name, onNameChange])

  /** Applies a batch of commits; returns the newly seen chat messages. */
  const absorb = useCallback((commits) => {
    const records = []
    commits.forEach((c) => {
      knownShasRef.current.add(c.sha)
      const d = c.commit?.committer?.date
      if (d && (!oldestDateRef.current || d < oldestDateRef.current)) oldestDateRef.current = d
      const rec = parseCommit(c)
      if (rec) records.push(rec)
    })
    const incoming = records.filter((r) => r.type === 'message')
    const removals = records.filter((r) => r.type === 'delete').map((r) => r.id)
    if (removals.length) setDeleted((prev) => new Set([...prev, ...removals]))
    if (incoming.length) {
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id))
        const added = incoming.filter((m) => !ids.has(m.id))
        return added.length ? [...prev, ...added].sort(byTime) : prev
      })
    }
    return { incoming, profileChanged: records.some((r) => r.type === 'profile') }
  }, [])

  // Initial load
  useEffect(() => {
    let cancelled = false
    Promise.all([gh.listCommits({ perPage: FIRST_PAGE }), refreshProfiles()])
      .then(([{ commits }]) => {
        if (cancelled) return
        absorb(commits)
        setHasOlder(commits.length === FIRST_PAGE)
        readyRef.current = true
      })
      .catch((err) => !cancelled && setError(err))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [gh, absorb, refreshProfiles])

  // Polling for new messages
  const poll = useCallback(async () => {
    if (!readyRef.current || pollingRef.current) return
    pollingRef.current = true
    try {
      const fresh = []
      let newEtag = etagRef.current
      for (let page = 1; page <= 10; page++) {
        const res = await gh.listCommits({ perPage: POLL_PAGE, page, etag: page === 1 ? etagRef.current : undefined })
        if (res.status === 304) break
        if (page === 1) newEtag = res.etag
        const unseen = res.commits.filter((c) => !knownShasRef.current.has(c.sha))
        fresh.push(...unseen)
        if (unseen.length < res.commits.length || res.commits.length < POLL_PAGE) break
      }
      etagRef.current = newEtag
      const { incoming, profileChanged } = absorb(fresh)
      if (profileChanged) await refreshProfiles()
      const fromOther = incoming.filter((m) => m.authorId !== me.id).length
      if (fromOther && document.hidden) {
        unreadRef.current += fromOther
        document.title = `(${unreadRef.current}) ${TITLE}`
        navigator.setAppBadge?.(unreadRef.current).catch(() => {})
      }
      setError((e) => (e && e.status !== 401 ? null : e))
    } catch (err) {
      setError(err)
    } finally {
      pollingRef.current = false
    }
  }, [gh, me.id, absorb, refreshProfiles])

  useEffect(() => {
    let timer
    const schedule = () => {
      timer = setTimeout(async () => {
        await poll()
        schedule()
      }, document.hidden ? POLL_HIDDEN_MS : POLL_VISIBLE_MS)
    }
    schedule()

    const onVisible = () => {
      if (document.hidden) return
      unreadRef.current = 0
      document.title = TITLE
      navigator.clearAppBadge?.().catch(() => {})
      poll()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', poll)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', poll)
    }
  }, [poll])

  const visible = useMemo(() => messages.filter((m) => !deleted.has(m.id)), [messages, deleted])

  // Scroll handling
  const scrollToBottom = useCallback(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [])

  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    if (prependRef.current != null) {
      el.scrollTop = el.scrollHeight - prependRef.current
      prependRef.current = null
    } else if (stickRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [visible])

  const onMediaLoad = useCallback(() => {
    if (stickRef.current) scrollToBottom()
  }, [scrollToBottom])

  function onScroll() {
    const el = listRef.current
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  async function loadOlder() {
    setLoadingOlder(true)
    try {
      const { commits } = await gh.listCommits({ perPage: FIRST_PAGE, until: oldestDateRef.current })
      const unseen = commits.filter((c) => !knownShasRef.current.has(c.sha))
      prependRef.current = listRef.current.scrollHeight - listRef.current.scrollTop
      absorb(unseen)
      setHasOlder(commits.length === FIRST_PAGE && unseen.length > 0)
    } catch (err) {
      setError(err)
    } finally {
      setLoadingOlder(false)
    }
  }

  async function send({ body, file, gifUrl }) {
    let media = null
    if (file) {
      const prepared = await prepareFile(file)
      const id = crypto.randomUUID()
      const path = mediaPath(id, new Date().toISOString(), prepared.ext)
      const upload = await gh.createFile(path, await blobToBase64(prepared.blob), `📎 ${myName}: ${path}`)
      knownShasRef.current.add(upload.commit.sha)
      seedMedia(path, prepared.blob)
      media = { path, type: prepared.kind }
    }
    const msg = newMessage({ author: me.id, name: myName, text: body, media, gif: gifUrl })
    const json = new Blob([JSON.stringify(msg, null, 2)], { type: 'application/json' })
    const res = await gh.createFile(messagePath(msg), await blobToBase64(json), commitMessage(msg))
    knownShasRef.current.add(res.commit.sha)
    stickRef.current = true
    setMessages((prev) => [...prev, { ...msg, type: 'message', sha: res.commit.sha }].sort(byTime))
  }

  const remove = useCallback(
    async (m) => {
      const res = await gh.deleteFile(messagePath(m), deleteCommitMessage(m, myName))
      if (res) knownShasRef.current.add(res.commit.sha)
      setDeleted((prev) => new Set([...prev, m.id]))
      setSelected(null)
      if (m.media?.path) {
        gh.deleteFile(m.media.path, `🗑 ${myName}: ${m.media.path}`)
          .then((r) => r && knownShasRef.current.add(r.commit.sha))
          .catch(() => {})
      }
    },
    [gh, myName],
  )

  const rows = []
  let prevAuthor = null
  visible.forEach((m, i) => {
    const prev = visible[i - 1]
    const date = new Date(m.createdAt)
    const author = resolveAuthor(people, m) ?? `name:${m.name}`
    const newDay = !prev || new Date(prev.createdAt).toDateString() !== date.toDateString()
    if (newDay) rows.push(<div key={`d${m.id}`} className="day">{dayLabel(date)}</div>)
    const startsGroup = newDay || prevAuthor !== author || date - new Date(prev.createdAt) > GROUP_GAP_MS
    prevAuthor = author
    const mine = author === me.id
    rows.push(
      <Message
        key={m.id}
        m={m}
        gh={gh}
        authorName={people[author]?.name ?? m.name}
        mine={mine}
        canDelete={mine || !m.authorId || (peopleLoaded && !people[m.authorId])}
        selected={selected === m.id}
        showHeader={startsGroup}
        onSelect={setSelected}
        onDelete={remove}
        onOpen={setLightbox}
        onMediaLoad={onMediaLoad}
      />,
    )
  })

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-title">{TITLE}</div>
        <button className="me-btn" onClick={() => setShowSettings(true)} aria-label="Nastavení">
          <span className="avatar">{myName.trim().charAt(0).toUpperCase()}</span>
          <span className="me-name">{myName}</span>
          <ChevronDown size={18} strokeWidth={2} />
        </button>
      </header>

      {error && (
        <div className="banner">
          <span>{error.message}</span>
          {error.status === 401 || error.status === 404 ? (
            <button className="link" onClick={onChangeToken}>Změnit token</button>
          ) : (
            <button className="link" onClick={() => setError(null)}>✕</button>
          )}
        </div>
      )}

      <main
        className="list"
        ref={listRef}
        onScroll={onScroll}
        onClick={(e) => {
          if (selected && !e.target.closest('.msg-actions')) setSelected(null)
        }}
      >
        {loading && <div className="spinner" />}
        {hasOlder && (
          <button className="btn btn-ghost older" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? 'Načítám…' : 'Načíst starší zprávy'}
          </button>
        )}
        {!loading && !error && !visible.length && <p className="muted center">Zatím tu nic není. Napiš první zprávu 👋</p>}
        {rows}
      </main>

      <Composer onSend={send} />

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="" />
        </div>
      )}

      {showSettings && (
        <Settings
          gh={gh}
          me={me}
          name={myName}
          people={people}
          onPeopleChange={setPeople}
          onRenamed={(p) => {
            setPeople(p)
            onNameChange(p[me.id]?.name ?? myName)
          }}
          onChangeToken={onChangeToken}
          onLogout={onLogout}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}
