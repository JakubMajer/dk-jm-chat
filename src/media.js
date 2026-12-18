export const MAX_BYTES = 50 * 1024 * 1024
const MAX_IMAGE_SIDE = 1920

function extOf(file, fallback) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(file.name || '')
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
    prepared = { blob: file, type, ext: 'gif', kind: 'gif' }
  } else if (type.startsWith('image/')) {
    try {
      prepared = { blob: await downscale(file), type: 'image/jpeg', ext: 'jpg', kind: 'image' }
    } catch {
      prepared = { blob: file, type, ext: extOf(file, 'jpg'), kind: 'image' }
    }
  } else if (type.startsWith('video/')) {
    prepared = { blob: file, type, ext: extOf(file, 'mp4'), kind: 'video' }
  } else {
    throw new Error('Tento typ souboru nejde poslat. Pošli obrázek, GIF nebo video.')
  }

  if (prepared.blob.size > MAX_BYTES) {
    throw new Error('Soubor je větší než 50 MB.')
  }
  return prepared
}
