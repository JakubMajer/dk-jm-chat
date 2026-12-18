import { useEffect, useState } from 'react'
import { GIPHY_KEY } from '../supabase.js'

export default function GifPicker({ onPick }) {
  const [q, setQ] = useState('')
  const [gifs, setGifs] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      const params = new URLSearchParams({ api_key: GIPHY_KEY, limit: '24', rating: 'pg-13', lang: 'cs' })
      const endpoint = q.trim() ? 'search' : 'trending'
      if (q.trim()) params.set('q', q.trim())
      try {
        const res = await fetch(`https://api.giphy.com/v1/gifs/${endpoint}?${params}`, { signal: ctrl.signal })
        const json = await res.json()
        setGifs(json.data ?? [])
        setError('')
      } catch (e) {
        if (e.name !== 'AbortError') setError('GIFy se nepodařilo načíst.')
      }
    }, 300)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q])

  return (
    <div className="gif-picker">
      <input placeholder="Hledat GIF…" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <div className="gif-grid">
        {gifs.map((g) => (
          <button
            key={g.id}
            className="gif-item"
            onClick={() => onPick(g.images.downsized_medium?.url || g.images.original.url)}
          >
            <img src={g.images.fixed_width_small?.url || g.images.fixed_width.url} alt={g.title} loading="lazy" />
          </button>
        ))}
      </div>
      <div className="gif-attribution">Powered by GIPHY</div>
    </div>
  )
}
