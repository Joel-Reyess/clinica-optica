import { z } from 'zod'

const esquema = z.object({
  usuario: z.string('Escribe tu usuario').trim().min(1, 'Escribe tu usuario').max(60),
  clave: z.string('Escribe tu contraseña').min(1, 'Escribe tu contraseña').max(200)
})

// Bloqueos (ventana de 15 min). Ninguno depende solo del nombre de usuario: si así fuera,
// cualquiera podría dejar fuera al administrador real escribiendo claves malas a propósito.
const VENTANA_MIN = 15
const MAX_FALLOS_USUARIO_IP = 5 // mismo usuario desde la misma IP
const MAX_FALLOS_IP = 15 // cualquier usuario desde la misma IP
const MAX_FALLOS_USUARIO = 60 // mismo usuario desde muchas IPs (ataque distribuido)

// Hash de relleno para gastar el mismo tiempo cuando el usuario no existe.
let relleno: Promise<string> | undefined

// POST /api/admin/login
export default defineEventHandler(async (event) => {
  limitar(event, 'login', 30, 15 * 60 * 1000) // freno general por IP

  const { usuario, clave } = await leerValidado(event, esquema)
  const nombre = usuario.toLowerCase()
  const ip = ipDe(event)
  const db = useDb()

  const contar = (extra: string, ...params: string[]) => (db.prepare(`
    SELECT COUNT(*) AS n FROM login_intentos
    WHERE exitoso = 0 AND creado_en > datetime('now', ?) AND ${extra}
  `).get(`-${VENTANA_MIN} minutes`, ...params) as { n: number }).n

  if (
    contar('usuario = ? AND ip = ?', nombre, ip) >= MAX_FALLOS_USUARIO_IP
    || contar('ip = ?', ip) >= MAX_FALLOS_IP
    || contar('usuario = ?', nombre) >= MAX_FALLOS_USUARIO
  ) {
    console.warn(`[seguridad] login bloqueado temporalmente usuario="${nombre.slice(0, 40)}" ip=${ip}`)
    throw createError({ statusCode: 429, statusMessage: 'Too Many Requests', message: 'Demasiados intentos fallidos. Espera unos minutos.' })
  }

  const fila = db.prepare('SELECT id, clave_hash, nombre, rol, activo FROM usuarios WHERE usuario = ?')
    .get(nombre) as { id: number, clave_hash: string, nombre: string, rol: string, activo: number } | undefined

  // Si el usuario no existe igual gastamos tiempo de cálculo, para no delatar cuáles existen.
  relleno ??= hashClave('relleno-no-es-una-clave-real')
  const ok = fila
    ? await verificarClave(clave, fila.clave_hash)
    : (await verificarClave(clave, await relleno), false)

  const entra = Boolean(ok && fila?.activo)
  db.prepare('INSERT INTO login_intentos (usuario, ip, exitoso) VALUES (?, ?, ?)').run(nombre.slice(0, 60), ip, entra ? 1 : 0)

  if (!entra || !fila) {
    console.warn(`[seguridad] login fallido usuario="${nombre.slice(0, 40)}" ip=${ip}`)
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'Usuario o contraseña incorrectos.' })
  }

  // Si el hash se guardó con parámetros viejos, se renueva con los actuales.
  if (necesitaRehash(fila.clave_hash)) {
    db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(await hashClave(clave), fila.id)
  }

  crearSesion(event, fila.id)
  return { usuario: nombre, nombre: fila.nombre, rol: fila.rol }
})
