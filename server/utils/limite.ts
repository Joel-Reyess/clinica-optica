import type { H3Event } from 'h3'

// Límite de peticiones por IP, en memoria. Suficiente para un solo servidor
// (un contenedor). Si algún día hay varios, habría que moverlo a la base de datos.
const registros = new Map<string, number[]>()

// IP del cliente. X-Forwarded-For lo puede escribir cualquiera, así que NO se lee el primer
// valor (el que el cliente controla). Cada proxy de confianza agrega al FINAL la IP de quien le
// habló; con N proxies delante, la IP real es la N-ésima contando desde el final.
// NUXT_PROXY_HOPS=1 detrás de Traefik/Dokploy; 0 (por defecto) usa la IP de la conexión directa.
export function ipDe(event: H3Event) {
  const saltos = Math.max(0, Math.min(5, Number(useRuntimeConfig().proxyHops) || 0))
  if (saltos > 0) {
    const cadena = String(getRequestHeader(event, 'x-forwarded-for') ?? '')
      .split(',').map(x => x.trim()).filter(Boolean)
    const ip = cadena[cadena.length - saltos]
    if (ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip)) return ip
  }
  return getRequestIP(event) ?? 'desconocida'
}

export function limitar(event: H3Event, grupo: string, max: number, ventanaMs: number) {
  const ahora = Date.now()
  const clave = `${grupo}:${ipDe(event)}`
  const recientes = (registros.get(clave) ?? []).filter(t => ahora - t < ventanaMs)

  if (recientes.length >= max) {
    registros.set(clave, recientes)
    const espera = Math.ceil((ventanaMs - (ahora - recientes[0]!)) / 1000)
    setResponseHeader(event, 'Retry-After', espera)
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
    })
  }

  recientes.push(ahora)
  registros.set(clave, recientes)

  // Limpieza ocasional para que el mapa no crezca sin fin.
  if (registros.size > 5000) {
    for (const [k, v] of registros) {
      if (!v.some(t => ahora - t < ventanaMs)) registros.delete(k)
    }
  }
}
