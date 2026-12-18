/*
 * Storage layout in the data repository (one commit per file):
 *   messages/YYYY/MM/DD/<timestamp>-<id>.json   one chat message
 *   media/YYYY/MM/<id>.<ext>                     uploaded photo / video / GIF
 *
 * The message JSON is also embedded in its commit message, so the whole chat
 * can be read from the commit list without downloading the files one by one.
 */

const VERSION = 1

export function messagePath(msg) {
  const d = msg.createdAt
  return `messages/${d.slice(0, 4)}/${d.slice(5, 7)}/${d.slice(8, 10)}/${d.replace(/[:.]/g, '-')}-${msg.id.slice(0, 8)}.json`
}

export function mediaPath(id, createdAt, ext) {
  return `media/${createdAt.slice(0, 4)}/${createdAt.slice(5, 7)}/${id}.${ext}`
}

export function newMessage({ name, text, media, gif }) {
  return {
    v: VERSION,
    id: crypto.randomUUID(),
    name,
    text: text || '',
    media: media || null,
    gif: gif || null,
    createdAt: new Date().toISOString(),
  }
}

function preview(msg) {
  if (msg.text) return msg.text.replace(/\s+/g, ' ').slice(0, 60)
  if (msg.gif || msg.media?.type === 'gif') return '[GIF]'
  if (msg.media?.type === 'video') return '[video]'
  return '[obrázek]'
}

export function commitMessage(msg) {
  return `💬 ${msg.name}: ${preview(msg)}\n\n${JSON.stringify(msg)}`
}

export function parseCommit(commit) {
  const text = commit.commit?.message ?? ''
  const i = text.indexOf('\n\n{')
  if (i < 0) return null
  try {
    const msg = JSON.parse(text.slice(i + 2))
    if (msg.v !== VERSION || !msg.id || !msg.createdAt) return null
    return { ...msg, sha: commit.sha }
  } catch {
    return null
  }
}
