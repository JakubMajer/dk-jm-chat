import { memo, useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { loadMedia } from '../media.js'

const LONG_PRESS_MS = 450
const timeFmt = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit' })
const URL_RE = /(https?:\/\/[^\s]+)/g
const EMOJI_ONLY_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u
const HAS_PICTO_RE = /\p{Extended_Pictographic}/u

function isEmojiOnly(text) {
  if (!text || !EMOJI_ONLY_RE.test(text) || !HAS_PICTO_RE.test(text)) return false
  return [...new Intl.Segmenter().segment(text.trim())].filter((s) => s.segment.trim()).length <= 6
}

function Linkified({ text }) {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer noopener">{part}</a>
    ) : (
      part
    ),
  )
}

function useMediaUrl(gh, path) {
  const [state, setState] = useState({ url: undefined })
  useEffect(() => {
    if (!path) return
    let cancelled = false
    loadMedia(gh, path).then(
      (url) => !cancelled && setState({ url }),
      () => !cancelled && setState({ url: null }),
    )
    return () => {
      cancelled = true
    }
  }, [gh, path])
  return state.url
}

function Media({ gh, m, onOpen, onMediaLoad }) {
  const stored = useMediaUrl(gh, m.media?.path)
  const url = m.gif || stored
  const type = m.gif ? 'gif' : m.media.type

  if (url === undefined) return <div className="media-placeholder"><div className="spinner" /></div>
  if (url === null) return <div className="media-placeholder">Soubor nelze načíst</div>
  if (type === 'video') {
    return <video className="media" src={url} controls playsInline preload="metadata" onLoadedMetadata={onMediaLoad} />
  }
  return <img className="media" src={url} alt="" loading="lazy" draggable={false} onLoad={onMediaLoad} onClick={() => onOpen(url)} />
}

/** Long press (touch) or right click (mouse) selects a message. */
function useLongPress(enabled, onLongPress) {
  const timer = useRef(null)
  const fired = useRef(false)
  if (!enabled) return {}
  const cancel = () => clearTimeout(timer.current)
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse') return
      fired.current = false
      cancel()
      timer.current = setTimeout(() => {
        fired.current = true
        navigator.vibrate?.(10)
        onLongPress()
      }, LONG_PRESS_MS)
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e) => {
      e.preventDefault()
      onLongPress()
    },
    onClickCapture: (e) => {
      if (fired.current) {
        fired.current = false
        e.preventDefault()
        e.stopPropagation()
      }
    },
  }
}

function Message({ m, gh, authorName, mine, canDelete, selected, showHeader, onSelect, onDelete, onOpen, onMediaLoad }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const press = useLongPress(canDelete, () => onSelect(m.id))
  const hasMedia = Boolean(m.media || m.gif)
  const big = !hasMedia && isEmojiOnly(m.text)
  const time = timeFmt.format(new Date(m.createdAt))

  async function confirmDelete() {
    setDeleting(true)
    setError('')
    try {
      await onDelete(m)
    } catch (err) {
      setError(err.message)
      setDeleting(false)
    }
  }

  return (
    <div className={`msg ${mine ? 'mine' : 'theirs'} ${showHeader ? 'first' : ''} ${selected ? 'selected' : ''}`}>
      {showHeader && (
        <div className="msg-head">
          <span className="msg-author">{authorName}</span>
          <span className="msg-time">{time}</span>
        </div>
      )}
      <div
        className={`bubble ${big ? 'bubble-emoji' : ''} ${hasMedia ? 'bubble-media' : ''} ${canDelete ? 'pressable' : ''}`}
        title={time}
        {...press}
      >
        {hasMedia && <Media gh={gh} m={m} onOpen={onOpen} onMediaLoad={onMediaLoad} />}
        {m.text && (
          <div className="msg-text">
            <Linkified text={m.text} />
          </div>
        )}
      </div>
      {selected && (
        <div className="msg-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => onSelect(null)} disabled={deleting}>Zrušit</button>
          <button className="btn btn-danger btn-sm" onClick={confirmDelete} disabled={deleting}>
            {deleting ? 'Mažu…' : (<><Trash2 size={16} strokeWidth={2} /> Smazat</>)}
          </button>
        </div>
      )}
      {selected && error && <p className="error small">{error}</p>}
    </div>
  )
}

export default memo(Message)
