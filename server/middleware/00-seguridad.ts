// Cabeceras de seguridad para todas las respuestas.
export default defineEventHandler((event) => {
  // Solo los métodos que la app usa. TRACE/TRACK/CONNECT sirven para ataques y no hacen falta.
  if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].includes(event.method)) {
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  }

  setResponseHeaders(event, {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Permitted-Cross-Domain-Policies': 'none'
  })
  removeResponseHeader(event, 'x-powered-by')

  if (getRequestProtocol(event, { xForwardedProto: true }) === 'https') {
    setResponseHeader(event, 'Strict-Transport-Security', 'max-age=31536000')
  }

  // Política de contenido: el navegador solo ejecuta scripts de este mismo sitio y
  // no deja que otro sitio meta esta página en un marco. (Solo en producción: en
  // desarrollo Nuxt necesita cosas extra para el recargado en vivo.)
  if (!import.meta.dev && !event.path.startsWith('/api/')) {
    setResponseHeader(event, 'Content-Security-Policy', [
      'default-src \'self\'',
      'script-src \'self\' \'unsafe-inline\'', // Nuxt inserta datos de la página en un <script>
      'style-src \'self\' \'unsafe-inline\'',
      'font-src \'self\' data:',
      'img-src \'self\' data: blob:',
      'connect-src \'self\'',
      'object-src \'none\'',
      'base-uri \'self\'',
      'form-action \'self\'',
      // Único contenido externo permitido: el mapa de Google de la página de contacto.
      'frame-src \'self\' https://maps.google.com https://www.google.com',
      'frame-ancestors \'self\''
    ].join('; '))
  }

  // Lo que viene de /api nunca se guarda en caché (puede tener datos personales)
  if (event.path.startsWith('/api/')) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
  }
})
