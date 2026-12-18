import { textToBase64 } from './github.js'
import { profileCommitMessage } from './messages.js'

const PATH = 'profiles.json'

export async function loadProfiles(gh) {
  const { data } = await gh.readJson(PATH)
  return data?.people ?? {}
}

/** Read-modify-write of profiles.json, retried when the other person changed it at the same moment. */
async function updateProfiles(gh, mutate, subject) {
  const subjectOf = typeof subject === 'function' ? subject : () => subject
  for (let attempt = 0; ; attempt++) {
    const { data, sha } = await gh.readJson(PATH)
    const people = { ...(data?.people ?? {}) }
    mutate(people)
    try {
      const content = await textToBase64(JSON.stringify({ v: 1, people }, null, 2) + '\n')
      await gh.writeFile(PATH, content, profileCommitMessage(subjectOf(people)), sha)
      return people
    } catch (err) {
      if (err.status === 409 && attempt < 4) continue
      throw err
    }
  }
}

export async function createProfile(gh, name) {
  const id = crypto.randomUUID()
  const people = await updateProfiles(gh, (p) => {
    p[id] = { name, aliases: [] }
  }, `Nový člověk: ${name}`)
  return { id, people }
}

export function renameProfile(gh, id, name) {
  return updateProfiles(gh, (p) => {
    const old = p[id] ?? { name, aliases: [] }
    const aliases = new Set([...(old.aliases ?? []), old.name])
    aliases.delete(name)
    p[id] = { ...old, name, aliases: [...aliases] }
  }, `Změna jména na ${name}`)
}

/** Finds who wrote a message: by authorId, or by name for messages written before profiles existed. */
export function resolveAuthor(people, msg) {
  if (msg.authorId && people[msg.authorId]) return msg.authorId
  for (const [id, p] of Object.entries(people)) {
    if (p.name === msg.name || p.aliases?.includes(msg.name)) return id
  }
  return null
}

export function deleteProfile(gh, id) {
  let name = ''
  return updateProfiles(gh, (p) => {
    name = p[id]?.name ?? ''
    delete p[id]
  }, () => `Smazán profil ${name || id}`)
}
