# Clínica Óptica — sitio web (Coatzacoalcos)

Nuxt 4 + API propia (Nitro) + SQLite. Un solo proyecto, un solo contenedor: el sitio público, el API y el panel del personal.

## Arrancar en tu computadora

```bash
pnpm install
cp .env.example .env      # y llena NUXT_ADMIN_USER / NUXT_ADMIN_PASSWORD (12+ caracteres)
pnpm dev                  # http://localhost:3000
```

Comandos útiles: `pnpm lint`, `pnpm typecheck`, `pnpm build`.
Requiere Node 22.13+ (usa el SQLite incluido en Node) y pnpm (`corepack enable`).

## Cómo está organizado

| Carpeta | Qué hay |
|---|---|
| `app/` | Sitio público y panel (`app/pages/admin`) |
| `server/api/solicitudes/` | Endpoints públicos de los 4 formularios (+ subida de receta) |
| `server/api/admin/` | Endpoints del panel. **Todos** exigen sesión (`server/middleware/10-admin.ts`) |
| `server/utils/` | Base de datos (`db.ts` con migraciones), auth, límites, correo, archivos |
| `shared/` | Esquemas de validación (zod) usados por el formulario **y** por el servidor |

Reglas que conviene mantener:
- Cambiar la base = **agregar** una migración al final de `MIGRACIONES` en `server/utils/db.ts`; nunca editar las anteriores.
- Un formulario nuevo = un esquema en `shared/schemas/`, un endpoint con `recibirSolicitud(...)` y una función en `useSolicitudes`.
- Errores de validación: `422` con `data.errors = { campo: ['mensaje'] }`.

## Variables de entorno

Ver `.env.example`. Las importantes en producción:

- `NUXT_ADMIN_USER`, `NUXT_ADMIN_PASSWORD`: crean el primer usuario **solo si la base no tiene usuarios**. Después se pueden quitar.
- `NUXT_DB_PATH`, `NUXT_UPLOADS_DIR`: dónde viven la base y los archivos (en Docker: `/data`).
- `NUXT_PUBLIC_SITE_URL`: dominio público (sitemap, canonical).
- `NUXT_SMTP_*`, `NUXT_CORREO_DE`, `NUXT_CORREO_AVISOS`: aviso por correo de cada solicitud nueva. Sin SMTP no se envía nada (las solicitudes igual se guardan).
- `NUXT_PUBLIC_WHATSAPP_NUMBER`: número único de WhatsApp del sitio.

## Despliegue (VPS con Docker / Dokploy)

1. Construir con el `Dockerfile` de la raíz (Dokploy: tipo "Dockerfile").
2. Montar un **volumen persistente en `/data`** (base, recetas, fotos y respaldos). Sin volumen se pierde todo al redeplegar.
3. Definir las variables de arriba. Poner el dominio con HTTPS (las cookies de sesión se marcan `secure` solas detrás de HTTPS).
4. Salud: `GET /api/health`.
5. Entrar a `/admin/login` con el usuario inicial.

Detrás de Traefik/Nginx se usa `X-Forwarded-For` para la IP real (límites y bloqueos de login).

## Respaldos

- Cada 24 h se guarda una copia de la base en `/data/respaldos` (últimas 14).
- Eso **no protege de perder el servidor**: copiar `/data` (base + `uploads/`) a otro lugar con regularidad (por ejemplo `rsync` o los respaldos del VPS). **Probar restaurar** al menos una vez.

## Seguridad (resumen)

- Formularios: límite por IP, tamaño máximo, campo trampa anti-bots, validación en servidor.
- Recetas: fuera de `public/`, tipo verificado por contenido, nombre aleatorio, solo se ven con sesión del personal.
- Panel: contraseñas con scrypt, sesión en cookie `httpOnly`/`sameSite=lax`, bloqueo tras 5 intentos fallidos, `/api/admin/**` protegido en el servidor.
- Medición de clics: solo nombre del botón y página; sin cookies ni datos personales.

## Pendientes del cliente — `TODO(cliente)`

- Confirmar número de WhatsApp/teléfono y correo de contacto.
- Correo que recibirá los avisos y credenciales SMTP.
- Horarios de atención (se editan en el panel → "Textos y horarios").
- Aviso de privacidad legal definitivo (`app/pages/privacidad.vue`).
- Dominio definitivo (`NUXT_PUBLIC_SITE_URL`) y cuentas/servidor a nombre de la clínica.
- Nombres y logotipos de las empresas con convenio que se pueden publicar (panel → "Convenios"), y catálogo real con marcas y fotos (panel → "Catálogo"). Mientras no haya productos se muestran modelos de muestra.
- Si quieren analítica externa o Search Console: IDs de verificación.

## Fase 2 (no incluida)

Membresía/Club, seguimiento de pedidos, agenda real con disponibilidad y asistente.


Para entender cómo está organizado el código (capas, carpetas, cómo agregar endpoints o migraciones), lee [ARCHITECTURE.md](ARCHITECTURE.md). Pruebas: `pnpm test`; todo junto en CI: plantilla en `docs/ci.yml` (cópiala a `.github/workflows/ci.yml` para activarla).

## Horarios de citas

- En el panel (**Horarios de citas**) se define, por día de la semana, si se atiende, hora de apertura/cierre y una pausa opcional; además duración de cada cita, citas por horario, anticipación mínima y cuántos días hacia adelante se puede reservar. También se pueden cerrar días concretos (festivos, vacaciones).
- La página de citas (`GET /api/citas/disponibilidad`) solo muestra días y horas libres. El servidor vuelve a validar el horario al recibir la cita (`verificar` en `recibirSolicitud`), así que no se puede reservar un horario ocupado ni inventado.
- Una cita ocupa su horario hasta que se marca como `cerrada` en el panel.
- `TODO(cliente)`: el horario inicial (lun–vie 9–18, sáb 9–14, domingo cerrado) es provisional; ajustarlo en el panel.

## Marcas y seguridad de entradas

- Las marcas se administran en **Marcas** y se eligen con un select al crear productos (evita duplicados mal escritos).
- Todo texto que entra se limpia (sin etiquetas, `<>` ni caracteres de control; nombres solo con letras) tanto en el formulario como en el servidor. El panel identifica solicitudes por una referencia aleatoria, nunca por su número interno.

## Auditoría de seguridad (OWASP Top 10)

Última revisión: ver el historial de git (rama `seguridad-owasp`). Qué se revisó y qué hace la app:

| Riesgo | Estado |
|---|---|
| A01 Control de acceso | Todo `/api/admin/**` pasa por `server/middleware/10-admin.ts` (sesión obligatoria). Se probaron variantes de ruta (`//`, mayúsculas, `%2F`, `..`, `;`): todas 401/404. Referencias aleatorias en lugar de ids. Archivos privados fuera de `public/`. |
| A02 Criptografía | Contraseñas con scrypt (N=2^15, r=8, p=3), parámetros guardados con el hash y renovación automática al iniciar sesión. Token de sesión aleatorio de 256 bits; en la base solo su hash. |
| A03 Inyección | Consultas SQL siempre con parámetros. Entradas validadas con zod y limpiadas (sin etiquetas ni caracteres de control). Sin `v-html`. |
| A04 Diseño inseguro | Límite de peticiones por IP, honeypot, receta solo 30 min y una vez por cotización, horarios revalidados en el servidor. Limpieza automática de eventos, intentos de login y sesiones viejas. |
| A05 Configuración | CSP sin terceros (solo tipografías del sistema), cabeceras de seguridad, sin `x-powered-by`, límites de tamaño antes de leer el cuerpo (411 si es "por partes"), contenedor sin root. |
| A06 Componentes vulnerables | `pnpm audit --prod` sin críticas ni altas. Las versiones mínimas corregidas de dependencias indirectas están en `overrides` de `pnpm-workspace.yaml`. Correr `pnpm audit --prod` antes de cada despliegue. |
| A07 Autenticación | Bloqueo por usuario+IP (5), por IP (15) y global por usuario (60) en 15 min; el administrador real no queda fuera por intentos ajenos. Cambio de contraseña en el panel (cierra las demás sesiones). Cookie `httpOnly`, `sameSite=lax`, `secure` con HTTPS. |
| A08 Integridad | Lockfile con versiones exactas, build reproducible con `--frozen-lockfile`. |
| A09 Registro y monitoreo | Tabla `auditoria` (quién hizo qué en el panel, sin guardar contenido) y avisos `[seguridad]` en los logs de login fallido, bloqueos y orígenes rechazados. |
| A10 SSRF | La app no hace peticiones a URLs que escriba el usuario. |

**IP real detrás de un proxy.** `X-Forwarded-For` lo puede escribir cualquiera. La app usa la IP que agregó tu proxy (la N-ésima desde el final) según `NUXT_PROXY_HOPS`: `1` con Traefik/Dokploy (ya viene así en el `Dockerfile`), `0` si se accede directo. **No publiques el puerto del contenedor**; solo debe entrar por el dominio con HTTPS.

**Pendiente (decisiones del cliente):** aviso de privacidad definitivo, cuánto tiempo se conservan solicitudes y recetas, respaldos fuera del servidor, y cifrado del disco del VPS.

**Datos en la URL.** Todos los formularios llevan `method="post"`: si se envían antes de que cargue JavaScript, los datos no aparecen en la dirección. Además `server/middleware/01-sin-secretos-en-url.ts` redirige cualquier GET que traiga `password`, `clave`, `token`… en la URL a la misma página sin esos datos.

**Rutas y SQL (revisión adicional).** Se probaron ~220 peticiones con payloads de inyección SQL contra todas las entradas (formularios, búsqueda, filtros, parámetros de ruta, login): ningún 500, ninguna fuga de datos y las tablas intactas. Todo SQL usa parámetros; las pocas consultas armadas con texto (`WHERE`, `SET`) solo reciben fragmentos fijos del código o nombres de columna de listas cerradas. También se probó que no se sirven archivos del proyecto (`.env`, `.git`, base de datos, código), que el recorrido de carpetas en las rutas de imágenes da 404, que las páginas `/admin/**` sin sesión redirigen a `/admin/login`, que no hay CORS abierto, que `TRACE` responde 405 y que la redirección del middleware de secretos en la URL no puede mandar a otro sitio. El endpoint de íconos ya no consulta servicios externos.
