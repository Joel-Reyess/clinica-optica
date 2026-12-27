// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ],

  devtools: {
    enabled: false
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'es-MX'
      },
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }
      ]
    }
  },

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    dbPath: './data/clinica.db',
    uploadsDir: './data/uploads',
    adminUser: '',
    adminPassword: '',
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    correoDe: '',
    correoAvisos: '',
    // Cuántos proxies de confianza hay delante (Traefik/Dokploy = 1). Con 0 se usa la IP de la conexión.
    proxyHops: '0',
    public: {
      siteUrl: 'http://localhost:3000',
      whatsappNumber: '529211371704'
    }
  },

  routeRules: {
    '/servicios': { redirect: '/lentes' },
    '/images/**': {
      headers: {
        'cache-control': 'public, max-age=604800'
      }
    },
    '/favicon.svg': {
      headers: {
        'cache-control': 'public, max-age=604800'
      }
    },
    '/favicon.ico': {
      headers: {
        'cache-control': 'public, max-age=604800'
      }
    },
    '/hero-eyewear-ping-pong.mp4': {
      headers: {
        'cache-control': 'public, max-age=86400'
      }
    }
  },

  experimental: {
    defaults: {
      nuxtLink: {
        prefetchOn: {
          visibility: false,
          interaction: true
        }
      }
    }
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    compressPublicAssets: {
      gzip: true,
      brotli: true
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  // La página usa solo tipografías del sistema (Arial, Georgia): no se descarga nada de terceros.
  fonts: {
    families: ['Arial', 'Helvetica Neue', 'Georgia', 'Times New Roman'].map(name => ({ name, provider: 'none' as const }))
  },

  // Los íconos salen del paquete instalado: el servidor no consulta la API de iconify (evita
  // peticiones salientes disparadas desde /api/_nuxt_icon por cualquier visitante).
  icon: {
    fallbackToApi: false,
    serverBundle: 'local'
  }
})
