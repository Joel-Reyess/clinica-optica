# Arquitectura

Aplicación **Nuxt 4** de un solo proceso: el mismo servidor Node (Nitro) sirve las páginas (SSR) y la API interna. Los datos viven en **SQLite** (`node:sqlite`), en un archivo dentro del volumen `/data`.

```
Navegador
   │  páginas (SSR + hidratación Vue)            fetch /api/...
   ▼                                              ▼
app/pages ─► app/composables ─────────────► server/api  (rutas HTTP, finas)
                                                │
                              shared/schemas ◄──┤ validación zod (misma en formulario y servidor)
                                                ▼
                                          server/utils  (lógica: solicitudes, agenda, auth, marcas…)
                                                ▼
                                       SQLite  /data/clinica.db  +  /data/uploads (archivos privados)
```

## Carpetas

| Carpeta | Qué va ahí | Regla |
|---|---|---|
| `app/pages` | Una página por ruta. `admin/` = panel del personal. | Solo presentación y estado de la pantalla. |
| `app/components` | Piezas reutilizables (navbar, footer, convenios, shell del admin). | Sin llamadas directas a la base. |
| `app/composables` | `useApi`, `useAdminApi`, `useSolicitudes`, `useSubmit`, `useWhatsapp`. | Aquí vive cómo se habla con la API. |
| `app/data` | Datos de referencia estáticos (productos de muestra). | Sin lógica. |
| `app/utils` | Funciones puras del cliente (errores de la API, borrador de receta). | |
| `server/api` | Un archivo por endpoint (`nombre.metodo.ts`). `admin/**` exige sesión. | Máximo ~60 líneas: validar, llamar a `utils`, responder. |
| `server/middleware` | Se ejecutan en este orden: `00` seguridad, `01` secretos en URL, `05` límites de tamaño, `10` puerta del panel. | Cualquier regla global va aquí, no en cada endpoint. |
| `server/utils` | Lógica de negocio y acceso a datos. `db.ts` abre SQLite y aplica migraciones. | Todo SQL con parámetros. |
| `server/plugins` | Tareas al arrancar (respaldos/limpieza, usuario admin inicial). | |
| `shared/schemas` | Esquemas zod compartidos por el formulario y el servidor. | **Una sola fuente de verdad** de las reglas de validación. |
| `tests` | Pruebas unitarias (vitest). | |

## Flujos

- **Solicitud pública** (cita, cotización, empresa, información): formulario → `useSolicitudes` → `POST /api/solicitudes/<tipo>` → `recibirSolicitud` (límite por IP, tamaño, honeypot, validación, guardado, aviso por correo) → `201 { ref }`.
- **Horarios de citas**: el panel define la semana, pausas y días cerrados (`/api/admin/agenda`). La página pide `/api/citas/disponibilidad` y el servidor revalida el horario al recibir la cita.
- **Panel**: `/admin/login` → cookie de sesión `httpOnly` → `server/middleware/10-admin.ts` protege todo `/api/admin/**`.

## Cómo agregar cosas

- **Un endpoint**: crea `server/api/.../nombre.metodo.ts`, valida con un esquema de `shared/schemas` (`leerValidado`) y pon la lógica en `server/utils` si pasa de unas líneas.
- **Un cambio en la base**: agrega una migración **nueva al final** de `MIGRACIONES` en `server/utils/db.ts`. Nunca edites una anterior.
- **Un campo de formulario**: cámbialo en el esquema de `shared/schemas` y el formulario y el servidor quedan alineados.

## Calidad

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm audit:prod`, `pnpm build` (plantilla de GitHub Actions en `docs/ci.yml`; para activarla cópiala a `.github/workflows/ci.yml`).
- Deuda conocida: las páginas públicas (`lentes`, `empresas`, `citas`, `contacto`…) son archivos grandes porque cada una trae sus propios estilos; conviene extraer botones, secciones y formularios comunes a componentes/estilos compartidos poco a poco.
