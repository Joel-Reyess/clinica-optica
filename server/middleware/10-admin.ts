// Protege TODO lo que cuelga de /api/admin. Es la puerta única: ningún endpoint
// del panel depende de que se acuerde revisar la sesión por su cuenta.
export default defineEventHandler((event) => {
  const ruta = event.path.split('?')[0]!
  if (!ruta.startsWith('/api/admin')) return
  if (ruta === '/api/admin/login' || ruta === '/api/admin/me') return // login y "¿quién soy?" lo resuelven ellos

  const usuario = exigirSesion(event)
  const escritura = !['GET', 'HEAD', 'OPTIONS'].includes(event.method)

  if (escritura) {
    // Defensa extra contra peticiones desde otros sitios (CSRF): el navegador dice desde dónde
    // sale la petición (Sec-Fetch-Site) y a nombre de qué sitio (Origin). Si no coincide con
    // este sitio, se rechaza. Los clientes que no son navegador (curl) no mandan ninguno.
    const sitio = getRequestHeader(event, 'sec-fetch-site')
    const origen = getRequestHeader(event, 'origin')
    let origenAjeno = false
    if (origen) {
      try {
        origenAjeno = new URL(origen).host !== getRequestHost(event, { xForwardedHost: true })
      } catch {
        origenAjeno = true
      }
    }
    if ((sitio && !['same-origin', 'none'].includes(sitio)) || origenAjeno) {
      console.warn(`[seguridad] escritura rechazada por origen usuario=${usuario.usuario} ruta=${ruta.slice(0, 80)} sitio=${sitio ?? '-'}`)
      throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: 'Origen no permitido.' })
    }

    // Bitácora: quién hizo qué (sin guardar el contenido de la petición).
    const ip = ipDe(event)
    event.node.res.once('finish', () => {
      try {
        useDb().prepare('INSERT INTO auditoria (usuario, metodo, ruta, estado, ip) VALUES (?, ?, ?, ?, ?)')
          .run(usuario.usuario, event.method, ruta.slice(0, 200), event.node.res.statusCode, ip)
      } catch (e) {
        console.error('[auditoria] no se pudo registrar:', e instanceof Error ? e.message : e)
      }
    })
  }
})
