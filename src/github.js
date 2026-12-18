const API = 'https://api.github.com'

export class GitHubError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function toError(res) {
  let message = res.statusText
  try {
    message = (await res.json()).message || message
  } catch {
    /* body is not JSON */
  }
  if (res.status === 401) message = 'Token je neplatný nebo vypršel.'
  if (res.status === 403 && /rate limit/i.test(message)) message = 'GitHub dočasně omezil počet požadavků. Zkus to za chvíli.'
  if (res.status === 404) message = 'Repozitář nebyl nalezen, nebo k němu token nemá přístup.'
  return new GitHubError(res.status, message)
}

/** Minimal GitHub REST client bound to one repository. */
export function createGitHub({ token, repo }) {
  async function req(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
    return fetch(`${API}${path}`, {
      method,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  return {
    repo,

    async getRepo() {
      const res = await req(`/repos/${repo}`)
      if (res.ok) return res.json()
      if (res.status !== 404) throw await toError(res)

      const user = await req('/user')
      if (!user.ok) throw await toError(user)
      const login = (await user.json()).login
      const list = await req('/user/repos?per_page=100&affiliation=owner,collaborator')
      const names = list.ok ? (await list.json()).map((r) => r.full_name) : []
      throw new GitHubError(
        404,
        `Token (účet ${login}) nemá přístup k repozitáři ${repo}. ` +
          (names.length
            ? `Má přístup jen k: ${names.join(', ')}.`
            : 'Nemá přístup k žádnému soukromému repozitáři – v nastavení tokenu vyber v „Repository access“ tento repozitář.'),
      )
    },

    /** Lists commits, newest first. An empty repository yields []. Returns status 304 when the ETag still matches. */
    async listCommits({ perPage = 50, page = 1, until, etag } = {}) {
      const params = new URLSearchParams({ per_page: String(perPage), page: String(page) })
      if (until) params.set('until', until)
      const res = await req(`/repos/${repo}/commits?${params}`, {
        headers: etag ? { 'If-None-Match': etag } : {},
      })
      if (res.status === 304) return { status: 304, etag, commits: [] }
      if (res.status === 409) return { status: 200, etag: null, commits: [] }
      if (!res.ok) throw await toError(res)
      return { status: 200, etag: res.headers.get('ETag'), commits: await res.json() }
    },

    /** Creates a file in its own commit. Retries when the other person committed at the same moment. */
    async createFile(path, base64, message) {
      for (let attempt = 0; ; attempt++) {
        const res = await req(`/repos/${repo}/contents/${encodePath(path)}`, {
          method: 'PUT',
          body: { message, content: base64 },
        })
        if (res.ok) return res.json()
        if ((res.status === 409 || res.status >= 500) && attempt < 4) {
          await sleep(400 + Math.random() * 800)
          continue
        }
        throw await toError(res)
      }
    },

    /** Writes a file; pass the current blob sha to overwrite. A stale sha throws GitHubError 409. */
    async writeFile(path, base64, message, sha) {
      const res = await req(`/repos/${repo}/contents/${encodePath(path)}`, {
        method: 'PUT',
        body: { message, content: base64, ...(sha ? { sha } : {}) },
      })
      if (res.ok) return res.json()
      if (res.status === 422 && !sha) throw new GitHubError(409, 'Soubor mezitím vznikl.')
      throw await toError(res)
    },

    /** Reads a JSON file. Returns { data: null, sha: null } when it does not exist yet. */
    async readJson(path) {
      const res = await req(`/repos/${repo}/contents/${encodePath(path)}`)
      if (res.status === 404) return { data: null, sha: null }
      if (!res.ok) throw await toError(res)
      const file = await res.json()
      const bytes = Uint8Array.from(atob(file.content.replace(/\n/g, '')), (c) => c.charCodeAt(0))
      return { data: JSON.parse(new TextDecoder().decode(bytes)), sha: file.sha }
    },

    /** Deletes a file in its own commit. Returns null when the file is already gone. */
    async deleteFile(path, message) {
      for (let attempt = 0; ; attempt++) {
        const meta = await req(`/repos/${repo}/contents/${encodePath(path)}`)
        if (meta.status === 404) return null
        if (!meta.ok) throw await toError(meta)
        const { sha } = await meta.json()
        const res = await req(`/repos/${repo}/contents/${encodePath(path)}`, {
          method: 'DELETE',
          body: { message, sha },
        })
        if (res.ok) return res.json()
        if ((res.status === 409 || res.status >= 500) && attempt < 4) {
          await sleep(400 + Math.random() * 800)
          continue
        }
        throw await toError(res)
      }
    },

    async getRaw(path) {
      const res = await req(`/repos/${repo}/contents/${encodePath(path)}`, { raw: true })
      if (!res.ok) throw await toError(res)
      return res.blob()
    },
  }
}

export const textToBase64 = (text) => blobToBase64(new Blob([text], { type: 'text/plain' }))
