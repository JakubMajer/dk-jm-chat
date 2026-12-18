import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowUp, Paperclip, Smile, X } from 'lucide-react'
import { GIPHY_KEY } from '../config.js'
import { useTheme } from '../theme.js'
import GifPicker from './GifPicker.jsx'

const EmojiPicker = lazy(() => import('emoji-picker-react'))
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

export default function Composer({ onSend }) {
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [panel, setPanel] = useState(null) // 'emoji' | 'gif' | null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { theme } = useTheme()
  const inputRef = useRef(null)
  const fileRef = useRef(null)

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    const el = inputRef.current
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [text])

  async function submit(extra = {}) {
    const body = text.trim()
    if (busy || (!body && !file && !extra.gifUrl)) return
    setBusy(true)
    setError('')
    try {
      await onSend({ body, file, ...extra })
      setText('')
      setFile(null)
      setPanel(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !isTouch && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  function insertEmoji(emoji) {
    const el = inputRef.current
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const next = text.slice(0, start) + emoji + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + emoji.length
    })
  }

  function onPick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) {
      setFile(f)
      setPanel(null)
      setError('')
    }
  }

  const toggle = (name) => setPanel((p) => (p === name ? null : name))
  const isVideo = file?.type.startsWith('video/')

  return (
    <footer className="composer">
      {panel === 'emoji' && (
        <div className="panel">
          <Suspense fallback={<div className="spinner" />}>
            <EmojiPicker
              onEmojiClick={(d) => insertEmoji(d.emoji)}
              width="100%"
              height={340}
              theme={theme}
              searchPlaceHolder="Hledat"
              previewConfig={{ showPreview: false }}
              lazyLoadEmojis
            />
          </Suspense>
        </div>
      )}
      {panel === 'gif' && (
        <div className="panel">
          <GifPicker onPick={(gifUrl) => submit({ gifUrl })} />
        </div>
      )}

      {file && (
        <div className="attachment">
          {preview && (isVideo ? <video src={preview} muted playsInline /> : <img src={preview} alt="" />)}
          <span className="attachment-name">{file.name}</span>
          <button className="icon-btn" onClick={() => setFile(null)} aria-label="Odebrat přílohu" disabled={busy}>
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
      )}
      {error && <p className="error composer-error">{error}</p>}

      <div className="composer-row">
        <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={onPick} />
        <button className="icon-btn" onClick={() => fileRef.current.click()} aria-label="Přidat fotku nebo video" disabled={busy}>
          <Paperclip size={22} strokeWidth={1.75} />
        </button>
        <button className={`icon-btn ${panel === 'emoji' ? 'active' : ''}`} onClick={() => toggle('emoji')} aria-label="Emoji">
          <Smile size={22} strokeWidth={1.75} />
        </button>
        {GIPHY_KEY && (
          <button className={`icon-btn gif-btn ${panel === 'gif' ? 'active' : ''}`} onClick={() => toggle('gif')} aria-label="GIF">
            GIF
          </button>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          placeholder="Zpráva…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button className="send-btn" onClick={() => submit()} disabled={busy || (!text.trim() && !file)} aria-label="Odeslat">
          {busy ? <span className="spinner spinner-sm" /> : <ArrowUp size={20} strokeWidth={2.25} />}
        </button>
      </div>
    </footer>
  )
}
