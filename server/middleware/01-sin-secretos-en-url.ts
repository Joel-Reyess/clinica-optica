// Una contraseña nunca debe viajar en la dirección (queda en el historial del navegador,
// en los logs del servidor y en el encabezado Referer). Si un formulario se envía antes de que
// cargue JavaScript, el navegador lo manda como GET con los campos en la URL: aquí se corta.
// Se responde con una redirección a la misma página SIN esos datos.
const SECRETOS = new Set(['password', 'clave', 'contrasena', 'contraseña', 'pass', 'pwd', 'token'])

export default defineEventHandler((event) => {
  if (!['GET', 'HEAD'].includes(event.method)) return
  const [rutaCruda, consulta] = event.path.split('?') as [string, string | undefined]
  // Una ruta que empiece con "//" se interpreta como OTRO sitio (//evil.com): se deja una sola barra.
  const ruta = '/' + rutaCruda.replace(/^[/\\]+/, '')
  if (!consulta || ruta.startsWith('/_nuxt/')) return

  const params = new URLSearchParams(consulta)
  const tiene = [...params.keys()].some(k => SECRETOS.has(k.toLowerCase()))
  if (!tiene) return

  // Se quitan los secretos y también el usuario, que va con ellos.
  for (const k of [...params.keys()]) {
    if (SECRETOS.has(k.toLowerCase()) || k.toLowerCase() === 'usuario') params.delete(k)
  }
  const resto = params.toString()
  return sendRedirect(event, ruta + (resto ? `?${resto}` : ''), 303)
})
