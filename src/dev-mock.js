// Dev only (npm run dev, then open with ?mock): in-memory fake of the GitHub API used by the app.
const files = new Map()
const commits = []
const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

function commit(message) {
  const sha = crypto.randomUUID().replace(/-/g, '')
  commits.unshift({ sha, commit: { message, committer: { date: new Date().toISOString() } } })
  return { commit: { sha } }
}

function seed() {
  const people = { a: { name: 'Jakub', aliases: [] }, b: { name: 'Dana', aliases: [] } }
  files.set('profiles.json', b64(JSON.stringify({ v: 1, people })))
  const t = Date.now() - 3600_000
  const msgs = [
    ['b', 'Dana', 'Ahoj! Jak se máš?'],
    ['a', 'Jakub', 'Ahoj, v pohodě 🙂 dneska jsem konečně dodělal tu appku'],
    ['a', 'Jakub', 'Zkus mi sem něco napsat'],
    ['b', 'Dana', '😍😍'],
    ['b', 'Dana', 'Vypadá to super, jen ta modrá mi nesedí'],
  ]
  msgs.forEach(([id, name, text], i) => {
    const m = { v: 1, id: crypto.randomUUID(), authorId: id, name, text, media: null, gif: null, createdAt: new Date(t + i * 60_000).toISOString() }
    commit(`💬 ${name}: ${text}\n\n${JSON.stringify(m)}`)
  })
}

export function installMock() {
  seed()
  const realFetch = window.fetch
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url)
    if (url.host !== 'api.github.com') return realFetch(input, init)
    const method = init.method || 'GET'
    const path = url.pathname
    const body = init.body ? JSON.parse(init.body) : null
    if (path === '/user') return json({ login: 'mock' })
    if (/^\/repos\/[^/]+\/[^/]+$/.test(path)) return json({ private: true })
    if (path.endsWith('/commits')) return json(commits.slice(0, Number(url.searchParams.get('per_page') || 30)))
    const m = path.match(/\/contents\/(.+)$/)
    if (m) {
      const file = decodeURIComponent(m[1])
      if (method === 'GET') return files.has(file) ? json({ sha: 'x', content: files.get(file) }) : json({ message: 'Not Found' }, 404)
      if (method === 'PUT') {
        files.set(file, body.content)
        return json(commit(body.message))
      }
      if (method === 'DELETE') {
        files.delete(file)
        return json(commit(body.message))
      }
    }
    return json({ message: 'mock: unhandled' }, 500)
  }
  localStorage.setItem('dkjm-settings', JSON.stringify({ token: 'mock', repo: 'mock/data', profileId: 'a', name: 'Jakub' }))
}
