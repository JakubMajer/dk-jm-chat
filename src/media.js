export const MAX_BYTES = 25 * 1024 * 1024
const MAX_IMAGE_SIDE = 1920
const CACHE = 'dkjm-media'

const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/mp4',
}

function extOf(name, fallback) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(name || '')
  return m ? m[1].toLowerCase() : fallback
}

async function downscale(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error('Obrázek se nepodařilo zpracovat.')
  return blob
}

/** Prepares a picked file for upload: images are shrunk to JPEG, GIFs and videos are kept as they are. */
export async function prepareFile(file) {
  const type = file.type || ''
  let prepared

  if (type === 'image/gif') {
    prepared = { blob: file, ext: 'gif', kind: 'gif' }
  } else if (type.startsWith('image/')) {
    try {
      prepared = { blob: await downscale(file), ext: 'jpg', kind: 'image' }
    } catch {
      prepared = { blob: file, ext: extOf(file.name, 'jpg'), kind: 'image' }
    }
  } else if (type.startsWith('video/')) {
    prepared = { blob: file, ext: extOf(file.name, 'mp4'), kind: 'video' }
  } else {
    throw new Error('Tento typ souboru nejde poslat. Pošli obrázek, GIF nebo video.')
  }

  if (prepared.blob.size > MAX_BYTES) {
    throw new Error('Soubor je větší než 25 MB. Zkus kratší video.')
  }
  return prepared
}

// Media cache: object URLs in memory + Cache Storage, so each file is downloaded from GitHub only once.
const loaded = new Map()
const cacheKey = (path) => new URL(`__media/${path}`, location.href).href

async function cacheGet(path) {
  try {
    const res = await (await caches.open(CACHE)).match(cacheKey(path))
    return res ? await res.blob() : null
  } catch {
    return null
  }
}

async function cachePut(path, blob) {
  try {
    await (await caches.open(CACHE)).put(cacheKey(path), new Response(blob))
  } catch {
    /* storage full or unavailable – not critical */
  }
}

const typed = (path, blob) => new Blob([blob], { type: MIME[extOf(path, '')] || blob.type })

export function seedMedia(path, blob) {
  const b = typed(path, blob)
  loaded.set(path, Promise.resolve(URL.createObjectURL(b)))
  cachePut(path, b)
}

export function loadMedia(gh, path) {
  if (!loaded.has(path)) {
    const p = (async () => {
      let blob = await cacheGet(path)
      if (!blob) {
        blob = typed(path, await gh.getRaw(path))
        cachePut(path, blob)
      }
      return URL.createObjectURL(typed(path, blob))
    })()
    p.catch(() => loaded.delete(path))
    loaded.set(path, p)
  }
  return loaded.get(path)
}
