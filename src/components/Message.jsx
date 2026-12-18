import { memo, useEffect, useState } from 'react'
import { loadMedia } from '../media.js'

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
  return <img className="media" src={url} alt="" loading="lazy" onLoad={onMediaLoad} onClick={() => onOpen(url)} />
}

function Message({ m, gh, mine, showHeader, onOpen, onMediaLoad }) {
  const hasMedia = Boolean(m.media || m.gif)
  const big = !hasMedia && isEmojiOnly(m.text)
  const time = timeFmt.format(new Date(m.createdAt))

  return (
    <div className={`msg ${mine ? 'mine' : 'theirs'} ${showHeader ? 'first' : ''}`}>
      {showHeader && (
        <div className="msg-head">
          <span className="msg-author">{m.name}</span>
          <span className="msg-time">{time}</span>
        </div>
      )}
      <div className={`bubble ${big ? 'bubble-emoji' : ''} ${hasMedia ? 'bubble-media' : ''}`} title={time}>
        {hasMedia && <Media gh={gh} m={m} onOpen={onOpen} onMediaLoad={onMediaLoad} />}
        {m.text && (
          <div className="msg-text">
            <Linkified text={m.text} />
          </div>
        )}
      </div>
    </div>
  )
}

export default memo(Message)
