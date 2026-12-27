import { z } from 'zod'

const esquema = z.object({
  actual: z.string('Escribe tu contraseña actual').min(1, 'Escribe tu contraseña actual').max(200),
  nueva: z.string('Escribe la contraseña nueva')
    .min(12, 'Usa al menos 12 caracteres')
    .max(200, 'Es demasiado larga')
    .refine(v => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), 'Mezcla mayúsculas, minúsculas y números')
})

// PUT /api/admin/clave — cambia tu propia contraseña y cierra tus otras sesiones
export default defineEventHandler(async (event) => {
  const u = exigirSesion(event)
  limitar(event, 'cambio-clave', 5, 15 * 60 * 1000)
  const { actual, nueva } = await leerValidado(event, esquema)

  const db = useDb()
  const fila = db.prepare('SELECT clave_hash FROM usuarios WHERE id = ?').get(u.id) as { clave_hash: string }
  if (!(await verificarClave(actual, fila.clave_hash))) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'Datos no válidos',
      data: { errors: { actual: ['La contraseña actual no es correcta.'] } }
    })
  }
  if (actual === nueva) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'Datos no válidos',
      data: { errors: { nueva: ['La contraseña nueva debe ser distinta.'] } }
    })
  }

  db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(await hashClave(nueva), u.id)
  // Cierra todas las sesiones (también las de quien pudiera tener la clave vieja) y abre una nueva.
  db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').run(u.id)
  crearSesion(event, u.id)
  return { ok: true }
})
