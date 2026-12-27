// El renderizador de Nuxt agrega "x-powered-by: Nuxt" al final; no hay por qué decirle a
// nadie qué tecnología usa el sitio.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('beforeResponse', (event) => {
    removeResponseHeader(event, 'x-powered-by')
  })
})
