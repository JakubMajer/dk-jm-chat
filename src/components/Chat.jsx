import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { blobToBase64 } from '../github.js'
import { prepareFile, seedMedia } from '../media.js'
import { commitMessage, mediaPath, messagePath, newMessage, parseCommit } from '../messages.js'
import Composer from './Composer.jsx'
import Message from './Message.jsx'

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

export default function Chat({ gh, me, onSettings, onLogout }) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [hasOlder, setHasOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [lightbox, setLightbox] = useState(null)

  const listRef = useRef(null)
  const stickRef = useRef(true)
  const prependRef = useRef(null)
  const knownShasRef = useRef(new Set())
  const oldestDateRef = useRef(null)
  const etagRef = useRef(null)
  const pollingRef = useRef(false)
  const readyRef = useRef(false)
  const unreadRef = useRef(0)

  const absorb = useCallback((commits) => {
    commits.forEach((c) => {
      knownShasRef.current.add(c.sha)
      const d = c.commit?.committer?.date
      if (d && (!oldestDateRef.current || d < oldestDateRef.current)) oldestDateRef.current = d
    })
    const incoming = commits.map(parseCommit).filter(Boolean)
    if (!incoming.length) return []
    setMessages((prev) => {
      const ids = new Set(prev.map((m) => m.id))
      const added = incoming.filter((m) => !ids.has(m.id))
      return added.length ? [...prev, ...added].sort(byTime) : prev
    })
    return incoming
  }, [])

  const fail = useCallback((err) => setError(err), [])

  // Initial load
  useEffect(() => {
    let cancelled = false
    gh.listCommits({ perPage: FIRST_PAGE })
      .then(({ commits }) => {
        if (cancelled) return
        absorb(commits)
        setHasOlder(commits.length === FIRST_PAGE)
        readyRef.current = true
      })
      .catch((err) => !cancelled && fail(err))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [gh, absorb, fail])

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
      const incoming = absorb(fresh)
      const fromOther = incoming.filter((m) => m.name !== me).length
      if (fromOther && document.hidden) {
        unreadRef.current += fromOther
        document.title = `(${unreadRef.current}) ${TITLE}`
        navigator.setAppBadge?.(unreadRef.current).catch(() => {})
      }
      setError((e) => (e && e.status !== 401 ? null : e))
    } catch (err) {
      fail(err)
    } finally {
      pollingRef.current = false
    }
  }, [gh, me, absorb, fail])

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
  }, [messages])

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
      fail(err)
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
      const upload = await gh.createFile(path, await blobToBase64(prepared.blob), `📎 ${me}: ${path}`)
      knownShasRef.current.add(upload.commit.sha)
      seedMedia(path, prepared.blob)
      media = { path, type: prepared.kind }
    }
    const msg = newMessage({ name: me, text: body, media, gif: gifUrl })
    const json = new Blob([JSON.stringify(msg, null, 2)], { type: 'application/json' })
    const res = await gh.createFile(messagePath(msg), await blobToBase64(json), commitMessage(msg))
    knownShasRef.current.add(res.commit.sha)
    stickRef.current = true
    setMessages((prev) => [...prev, { ...msg, sha: res.commit.sha }].sort(byTime))
  }

  const rows = []
  messages.forEach((m, i) => {
    const prev = messages[i - 1]
    const date = new Date(m.createdAt)
    const newDay = !prev || new Date(prev.createdAt).toDateString() !== date.toDateString()
    if (newDay) rows.push(<div key={`d${m.id}`} className="day">{dayLabel(date)}</div>)
    const startsGroup = newDay || prev.name !== m.name || date - new Date(prev.createdAt) > GROUP_GAP_MS
    rows.push(
      <Message
        key={m.id}
        m={m}
        gh={gh}
        mine={m.name === me}
        showHeader={startsGroup}
        onOpen={setLightbox}
        onMediaLoad={onMediaLoad}
      />,
    )
  })

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-title">{TITLE}</div>
        <div className="topbar-me">
          <button className="link" onClick={onSettings}>{me}</button>
          <button className="link" onClick={onLogout}>Odhlásit</button>
        </div>
      </header>

      {error && (
        <div className="banner">
          <span>{error.message}</span>
          {error.status === 401 || error.status === 404 ? (
            <button className="link" onClick={onSettings}>Nastavení</button>
          ) : (
            <button className="link" onClick={() => setError(null)}>✕</button>
          )}
        </div>
      )}

      <main className="list" ref={listRef} onScroll={onScroll}>
        {loading && <div className="spinner" />}
        {hasOlder && (
          <button className="btn btn-ghost older" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? 'Načítám…' : 'Načíst starší zprávy'}
          </button>
        )}
        {!loading && !error && !messages.length && <p className="muted center">Zatím tu nic není. Napiš první zprávu 👋</p>}
        {rows}
      </main>

      <Composer onSend={send} />

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="" />
        </div>
      )}
    </div>
  )
}
