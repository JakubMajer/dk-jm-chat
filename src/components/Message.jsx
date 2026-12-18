import { memo } from 'react'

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

function Media({ m, url, onOpen, onMediaLoad }) {
  if (url === undefined) return <div className="media-placeholder"><div className="spinner" /></div>
  if (url === null) return <div className="media-placeholder">Soubor nelze načíst</div>
  if (m.media_type === 'video') {
    return <video className="media" src={url} controls playsInline preload="metadata" onLoadedMetadata={onMediaLoad} />
  }
  return <img className="media" src={url} alt="" loading="lazy" onLoad={onMediaLoad} onClick={() => onOpen(url)} />
}

function Message({ m, mine, author, showHeader, url, onOpen, onMediaLoad }) {
  const hasMedia = Boolean(m.media_path || m.media_url)
  const big = !hasMedia && isEmojiOnly(m.body)
  const time = timeFmt.format(new Date(m.created_at))

  return (
    <div className={`msg ${mine ? 'mine' : 'theirs'} ${showHeader ? 'first' : ''}`}>
      {showHeader && (
        <div className="msg-head">
          <span className="msg-author">{author}</span>
          <span className="msg-time">{time}</span>
        </div>
      )}
      <div className={`bubble ${big ? 'bubble-emoji' : ''} ${hasMedia ? 'bubble-media' : ''}`} title={time}>
        {hasMedia && <Media m={m} url={url} onOpen={onOpen} onMediaLoad={onMediaLoad} />}
        {m.body && (
          <div className="msg-text">
            <Linkified text={m.body} />
          </div>
        )}
      </div>
    </div>
  )
}

export default memo(Message)
