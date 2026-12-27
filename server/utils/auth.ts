import type { H3Event } from 'h3'
import type { ScryptOptions } from 'node:crypto'
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scryptRaw = promisify(scryptCb) as (p: string, s: Buffer, n: number, o: ScryptOptions) => Promise<Buffer>

const COOKIE = 'co_sesion'
const HORAS_SESION = 8

export interface UsuarioSesion {
  id: number
  usuario: string
  nombre: string
  rol: 'admin' | 'personal'
}

// ---- contraseñas: scrypt con sal aleatoria; nunca se guarda la clave en claro.
// Formato actual: scrypt$N$r$p$sal$hash (los parámetros viajan con el hash, así se pueden
// subir con el tiempo). El formato viejo scrypt$sal$hash (N=16384) se sigue aceptando y se
// vuelve a guardar con los parámetros nuevos en el siguiente inicio de sesión correcto.
const PARAMS = { N: 2 ** 15, r: 8, p: 3 } // recomendación OWASP: N=2^15, r=8, p=3
const MAXMEM = 128 * 1024 * 1024
const LARGO_HASH = 64

// Cada cálculo usa ~32 MB: se hacen de uno en uno para que una ráfaga de intentos no agote la memoria.
let cola: Promise<unknown> = Promise.resolve()
function scrypt(clave: string, sal: Buffer, largo: number, o: { N: number, r: number, p: number }) {
  const tarea = cola.then(() => scryptRaw(clave, sal, largo, { ...o, maxmem: MAXMEM }))
  cola = tarea.catch(() => {})
  return tarea
}

export async function hashClave(clave: string) {
  const sal = randomBytes(16)
  const hash = await scrypt(clave, sal, LARGO_HASH, PARAMS)
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${sal.toString('hex')}$${hash.toString('hex')}`
}

export function necesitaRehash(guardado: string) {
  return guardado.split('$').length !== 6 || Number(guardado.split('$')[1]) < PARAMS.N
}

export async function verificarClave(clave: string, guardado: string) {
  const partes = guardado.split('$')
  let o = { N: 16384, r: 8, p: 1 }
  let salHex: string | undefined
  let hashHex: string | undefined
  if (partes.length === 6) {
    o = { N: Number(partes[1]), r: Number(partes[2]), p: Number(partes[3]) }
    ;[, , , , salHex, hashHex] = partes
  } else {
    ;[, salHex, hashHex] = partes
  }
  if (partes[0] !== 'scrypt' || !salHex || !hashHex) return false
  if (![o.N, o.r, o.p].every(Number.isInteger) || o.N > 2 ** 17 || o.r > 16 || o.p > 8) return false
  const esperado = Buffer.from(hashHex, 'hex')
  if (!esperado.length) return false
  const real = await scrypt(clave, Buffer.from(salHex, 'hex'), esperado.length, o)
  return timingSafeEqual(real, esperado)
}

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')

function cookieSegura(event: H3Event) {
  return getRequestProtocol(event, { xForwardedProto: true }) === 'https'
}

export function crearSesion(event: H3Event, usuarioId: number) {
  const token = randomBytes(32).toString('base64url')
  const db = useDb()
  db.prepare(`DELETE FROM sesiones WHERE expira_en < datetime('now')`).run()
  db.prepare(`INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES (?, ?, datetime('now', ?))`)
    .run(hashToken(token), usuarioId, `+${HORAS_SESION} hours`)

  setCookie(event, COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSegura(event),
    path: '/',
    maxAge: HORAS_SESION * 3600
  })
}

export function cerrarSesion(event: H3Event) {
  const token = getCookie(event, COOKIE)
  if (token) useDb().prepare('DELETE FROM sesiones WHERE token_hash = ?').run(hashToken(token))
  deleteCookie(event, COOKIE, { path: '/' })
}

export function usuarioActual(event: H3Event): UsuarioSesion | null {
  const token = getCookie(event, COOKIE)
  if (!token) return null
  const fila = useDb().prepare(`
    SELECT u.id, u.usuario, u.nombre, u.rol
    FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.token_hash = ? AND s.expira_en > datetime('now') AND u.activo = 1
  `).get(hashToken(token)) as UsuarioSesion | undefined
  return fila ?? null
}

export function exigirSesion(event: H3Event): UsuarioSesion {
  const u = usuarioActual(event)
  if (!u) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'Inicia sesión para continuar.' })
  }
  return u
}

export function exigirAdmin(event: H3Event): UsuarioSesion {
  const u = exigirSesion(event)
  if (u.rol !== 'admin') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: 'No tienes permiso para esto.' })
  }
  return u
}
