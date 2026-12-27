// Límites de tamaño ANTES de leer el cuerpo. Los endpoints revisan Content-Length, pero una
// petición "por partes" (chunked) no lo trae y se leería completa en memoria.
const MAX_JSON = 256 * 1024 // 256 KB
const MAX_ARCHIVO = 11 * 1024 * 1024 // receta 10 MB + margen del formulario

export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/')) return
  if (['GET', 'HEAD', 'OPTIONS'].includes(event.method)) return

  const encabezado = getRequestHeader(event, 'content-length')
  const largo = Number(encabezado ?? 0)

  if (!encabezado && getRequestHeader(event, 'transfer-encoding')) {
    throw createError({ statusCode: 411, statusMessage: 'Length Required', message: 'Falta el tamaño de la petición.' })
  }
  if (!Number.isFinite(largo) || largo < 0) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request' })
  }

  const tipo = String(getRequestHeader(event, 'content-type') ?? '').toLowerCase()
  const maximo = tipo.startsWith('multipart/form-data') ? MAX_ARCHIVO : MAX_JSON
  if (largo > maximo) {
    throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: 'La petición es demasiado grande.' })
  }
})
