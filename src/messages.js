/*
 * Storage layout in the data repository (one commit per change):
 *   profiles.json                                who is who: { people: { <id>: { name, aliases } } }
 *   messages/YYYY/MM/DD/<timestamp>-<id>.json   one chat message
 *   media/YYYY/MM/<id>.<ext>                     uploaded photo / video / GIF
 *
 * Every commit made by the app carries a JSON record in its commit message,
 * so the whole chat (messages, deletions, profile changes) is read from the
 * commit list without downloading the files one by one.
 */

const VERSION = 1

export function messagePath(msg) {
  const d = msg.createdAt
  return `messages/${d.slice(0, 4)}/${d.slice(5, 7)}/${d.slice(8, 10)}/${d.replace(/[:.]/g, '-')}-${msg.id.slice(0, 8)}.json`
}

export function mediaPath(id, createdAt, ext) {
  return `media/${createdAt.slice(0, 4)}/${createdAt.slice(5, 7)}/${id}.${ext}`
}

export function newMessage({ author, name, text, media, gif }) {
  return {
    v: VERSION,
    id: crypto.randomUUID(),
    authorId: author,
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

const withRecord = (subject, record) => `${subject}\n\n${JSON.stringify(record)}`

export function commitMessage(msg) {
  return withRecord(`💬 ${msg.name}: ${preview(msg)}`, msg)
}

export function deleteCommitMessage(msg, byName) {
  return withRecord(`🗑 ${byName} smazal(a) zprávu: ${preview(msg)}`, {
    v: VERSION,
    type: 'delete',
    id: msg.id,
    createdAt: new Date().toISOString(),
  })
}

export function profileCommitMessage(subject) {
  return withRecord(`👤 ${subject}`, { v: VERSION, type: 'profile', createdAt: new Date().toISOString() })
}

/** Returns { type: 'message' | 'delete' | 'profile', ... } or null for commits not made by the app. */
export function parseCommit(commit) {
  const text = commit.commit?.message ?? ''
  const i = text.indexOf('\n\n{')
  if (i < 0) return null
  try {
    const rec = JSON.parse(text.slice(i + 2))
    if (rec.v !== VERSION || !rec.createdAt) return null
    if (rec.type === 'delete') return rec.id ? rec : null
    if (rec.type === 'profile') return rec
    return rec.id ? { ...rec, type: 'message', sha: commit.sha } : null
  } catch {
    return null
  }
}
