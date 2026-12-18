import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BUCKET, supabase } from '../supabase.js'
import { prepareFile } from '../media.js'
import Composer from './Composer.jsx'
import Message from './Message.jsx'

const PAGE = 50
const SIGNED_URL_TTL = 60 * 60 * 24 * 7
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

export default function Chat({ me }) {
  const [profiles, setProfiles] = useState({ [me.id]: me })
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasOlder, setHasOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [urls, setUrls] = useState({})
  const [lightbox, setLightbox] = useState(null)

  const listRef = useRef(null)
  const stickRef = useRef(true)
  const prependRef = useRef(null)
  const lastIdRef = useRef(0)
  const pendingUrlsRef = useRef(new Set())
  const unreadRef = useRef(0)
  const profilesRef = useRef(profiles)
  profilesRef.current = profiles

  const merge = useCallback((incoming) => {
    if (!incoming.length) return
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]))
      incoming.forEach((m) => map.set(m.id, m))
      return [...map.values()].sort((a, b) => a.id - b.id)
    })
  }, [])

  const loadProfiles = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('id, name')
    if (data) setProfiles(Object.fromEntries(data.map((p) => [p.id, p])))
  }, [])

  const fetchNewer = useCallback(async () => {
    if (!lastIdRef.current) return
    const { data } = await supabase
      .from('messages')
      .select('*')
      .gt('id', lastIdRef.current)
      .order('id', { ascending: true })
    if (data) merge(data)
  }, [merge])

  useEffect(() => {
    lastIdRef.current = messages.length ? messages[messages.length - 1].id : 0
  }, [messages])

  // Initial load
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [, { data, error }] = await Promise.all([
        loadProfiles(),
        supabase.from('messages').select('*').order('id', { ascending: false }).limit(PAGE),
      ])
      if (cancelled) return
      if (error) setLoadError(error.message)
      else {
        merge(data.reverse())
        setHasOlder(data.length === PAGE)
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [loadProfiles, merge])

  // Realtime + catch-up after the app comes back from background
  useEffect(() => {
    const channel = supabase
      .channel('messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new
        merge([m])
        if (!profilesRef.current[m.user_id]) loadProfiles()
        if (m.user_id !== me.id && document.hidden) {
          unreadRef.current += 1
          document.title = `(${unreadRef.current}) ${TITLE}`
          navigator.setAppBadge?.(unreadRef.current).catch(() => {})
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') fetchNewer()
      })

    const onVisible = () => {
      if (document.hidden) return
      unreadRef.current = 0
      document.title = TITLE
      navigator.clearAppBadge?.().catch(() => {})
      fetchNewer()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', fetchNewer)
    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', fetchNewer)
    }
  }, [me.id, merge, fetchNewer, loadProfiles])

  // Signed URLs for stored media
  useEffect(() => {
    const missing = messages
      .map((m) => m.media_path)
      .filter((p) => p && !(p in urls) && !pendingUrlsRef.current.has(p))
    if (!missing.length) return
    missing.forEach((p) => pendingUrlsRef.current.add(p))
    supabase.storage
      .from(BUCKET)
      .createSignedUrls(missing, SIGNED_URL_TTL)
      .then(({ data }) => {
        setUrls((u) => {
          const next = { ...u }
          missing.forEach((p) => {
            next[p] = data?.find((d) => d.path === p)?.signedUrl ?? null
          })
          return next
        })
      })
      .finally(() => missing.forEach((p) => pendingUrlsRef.current.delete(p)))
  }, [messages, urls])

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
    if (!messages.length) return
    setLoadingOlder(true)
    const { data } = await supabase
      .from('messages')
      .select('*')
      .lt('id', messages[0].id)
      .order('id', { ascending: false })
      .limit(PAGE)
    setLoadingOlder(false)
    if (!data) return
    prependRef.current = listRef.current.scrollHeight - listRef.current.scrollTop
    merge(data.reverse())
    setHasOlder(data.length === PAGE)
  }

  async function send({ body, file, gifUrl }) {
    let media = {}
    if (file) {
      const prepared = await prepareFile(file)
      const path = `${me.id}/${crypto.randomUUID()}.${prepared.ext}`
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, prepared.blob, { contentType: prepared.type, cacheControl: '31536000' })
      if (error) throw new Error(`Nahrání selhalo: ${error.message}`)
      if (file instanceof File) setUrls((u) => ({ ...u, [path]: URL.createObjectURL(prepared.blob) }))
      media = { media_path: path, media_type: prepared.kind }
    } else if (gifUrl) {
      media = { media_url: gifUrl, media_type: 'gif' }
    }
    const { data, error } = await supabase
      .from('messages')
      .insert({ body: body || null, ...media })
      .select()
      .single()
    if (error) throw new Error(`Zprávu se nepodařilo odeslat: ${error.message}`)
    stickRef.current = true
    merge([data])
  }

  const rows = []
  messages.forEach((m, i) => {
    const prev = messages[i - 1]
    const date = new Date(m.created_at)
    const newDay = !prev || new Date(prev.created_at).toDateString() !== date.toDateString()
    if (newDay) rows.push(<div key={`d${m.id}`} className="day">{dayLabel(date)}</div>)
    const startsGroup =
      newDay || prev.user_id !== m.user_id || date - new Date(prev.created_at) > GROUP_GAP_MS
    rows.push(
      <Message
        key={m.id}
        m={m}
        mine={m.user_id === me.id}
        author={profiles[m.user_id]?.name ?? '…'}
        showHeader={startsGroup}
        url={m.media_path ? urls[m.media_path] : m.media_url}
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
          <span>{me.name}</span>
          <button className="link" onClick={() => supabase.auth.signOut()}>Odhlásit</button>
        </div>
      </header>

      <main className="list" ref={listRef} onScroll={onScroll}>
        {loading && <div className="spinner" />}
        {loadError && <p className="error center">Nepodařilo se načíst zprávy: {loadError}</p>}
        {hasOlder && (
          <button className="btn btn-ghost older" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? 'Načítám…' : 'Načíst starší zprávy'}
          </button>
        )}
        {!loading && !loadError && !messages.length && <p className="muted center">Zatím tu nic není. Napiš první zprávu 👋</p>}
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
