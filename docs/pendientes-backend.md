# Pendientes de backend

Qué falta para que la app funcione con datos reales, y para abrir una API pública que permita cargar gastos desde afuera. Las pantallas ya están hechas (rama `diseno-pantallas`), pero hoy guardan todo en memoria ([src/state/store.tsx](../src/state/store.tsx)).

Orden sugerido: 1 → 2 → 3 → 4 → 5, y la API (6) cuando las funciones de la base (3) estén listas, porque las reutiliza.

---

## 1. Esquema: correcciones a la migración inicial

Hecho en [0002_correcciones_esquema.sql](../supabase/migrations/0002_correcciones_esquema.sql), probado con `npm run test:db` ([supabase/tests/esquema.test.mjs](../supabase/tests/esquema.test.mjs)).

- [x] **Alta automática de perfil.** Un trigger en `auth.users` que cree la fila en `profiles` al registrarse. Hoy nada la crea.
- [x] **`settlements`:** agregar `method` (`transfer` | `cash`) y `paid_on date`. La app los usa y la tabla no los tiene.
- [x] **`expenses.rate_source`:** sumar `ref`, que es lo que usa la app para el peso chileno y el real. Hoy el `check` lo rechazaría.
- [x] **`group_members`:** agregar `hue` (color del avatar) y `role` (`admin` | `member`). Además, un miembro con gastos ya no se puede borrar (antes se borraban sus pagos en cascada y los balances quedaban mal).
- [x] **Permisos más finos.** La política `"miembros de mis grupos"` era `for all`: cualquier miembro podía borrar o editar a otros. Quedó separada: cualquier miembro suma invitados, y solo el admin edita o quita miembros y edita el grupo.
- [x] **Gastos borrados.** `deleted_at` existe pero nada lo filtra. Excluirlos en las consultas, o con una vista `active_expenses`.
- [x] **Datos de origen.** Columnas `source` (`app` | `api`) y `external_id` en `expenses`, con `unique (group_id, external_id)`. Sirven para la API (sección 6) y para evitar duplicados.
- [ ] **Tipos de TypeScript.** Generarlos con `supabase gen types typescript` en `src/lib/database.types.ts` y regenerarlos con cada migración. *Pendiente: necesita el proyecto de Supabase vinculado (o Docker para la base local).*

## 2. Ingreso de usuarios (etapa 2 del plan)

- [x] **Registro con email, usuario y contraseña** (migración `0006`), con "Me olvidé la contraseña". Reemplazó al ingreso con código por mail, que necesitaba SMTP propio para editar la plantilla.
- [ ] **Activar Google y Apple en Supabase.** El código está; los botones aparecen solos cuando el proveedor está activo. Pasos en [despliegue.md](despliegue.md#3-ingreso-de-usuarios-authentication).

- [x] **Email:** código por mail con `supabase.auth.signInWithOtp`.
- [x] **Google:** OAuth con `expo-web-browser` y redirección al esquema `cuentasclaras://`. En la web, `detectSessionInUrl` ya está activo en [supabase.web.ts](../src/lib/supabase.web.ts).
- [x] **Apple:** `expo-apple-authentication` y `signInWithIdToken`. `app.json` ya tiene `usesAppleSignIn`.
- [x] **Sesión en la app.** Reemplazar `signedIn` del store por la sesión de Supabase (`onAuthStateChange`), y usar `Stack.Protected` o el `Redirect` actual.
- [x] **Perfil guardado.** Nombre, alias y moneda preferida en `profiles`. El tema puede quedar guardado solo en el dispositivo.
- [x] **Cerrar sesión** con `supabase.auth.signOut()`.

## 3. Funciones en la base (RPC)

Todo lo que escribe varias tablas a la vez va en una función de Postgres. Así queda en una sola transacción, y la app y la API usan exactamente la misma validación.

- [x] **`create_group(name, emoji, base_currency, starts_on, ends_on)`:** crea el grupo y agrega al creador como miembro admin en un solo paso.
- [x] **`join_group(invite_code)`:** se usa con `security definer`, porque alguien que todavía no es miembro no puede leer el grupo por los permisos (RLS).
- [x] **`add_guest(group_id, display_name)`:** agrega un miembro sin cuenta.
- [x] **`claim_guest(member_id)`:** cuando un invitado sin cuenta se registra, se queda con su lugar (asigna `user_id`), como promete la pantalla Invitar.
- [x] **`create_expense(...)`:** inserta el gasto, quién pagó y cuánto le toca a cada uno. Tiene que validar todo esto:
  - todos los miembros son del grupo;
  - la suma de pagadores es igual a la suma de partes, y las dos dan `round(amount × exchange_rate)`;
  - los montos son enteros mayores que cero;
  - si la moneda es distinta de la base, hay cotización.
- [x] **`update_expense` y `delete_expense`:** el borrado es lógico (`deleted_at`). La app todavía no tiene pantalla para editar gastos.
- [x] **`record_settlement(group_id, from, to, amount, method)`:** valida que el monto no supere la deuda actual.
- [x] **`group_balances(group_id)`:** devuelve el balance neto por miembro. Las deudas simplificadas se pueden seguir calculando en el cliente con `simplifyDebts`.

## 4. Conectar la app a Supabase

- [x] **Capa de datos.** Reemplazar el estado en memoria por consultas a Supabase, con la misma forma que hoy usan las pantallas (`useStore` / `useGroup`). Así las pantallas casi no cambian.
- [ ] **Estados de pantalla:** carga, error y "sin conexión" (el diseño tiene el aviso). *Parcial: hay estados de carga y errores con aviso; falta el aviso de "sin conexión".*
- [x] **Tiempo real.** Suscribirse con Supabase Realtime a `expenses` y `settlements` del grupo abierto, para que los gastos de otros aparezcan solos.
- [ ] **Invitaciones.** Ruta `src/app/u/[code].tsx` que llame a `join_group`, y universal links / app links en `app.json`. En la web, el rewrite de [vercel.json](../vercel.json) ya cubre la ruta. *Hecha la ruta `u/[code]` (también deja quedarse con el lugar de un invitado). Faltan los universal links / app links en `app.json`: ver [despliegue.md](despliegue.md#6-links-de-invitación).*
- [ ] **Dominio.** Definir el dominio real y cambiarlo en [src/lib/links.ts](../src/lib/links.ts).
- [ ] **Sin conexión (opcional para el MVP).** Una cola local de gastos con `expo-sqlite` que se sincroniza al volver.

## 5. Cotizaciones (etapa 6 del plan)

- [x] **Edge Function `fetch-rates`:** trae el dólar oficial y el blue (por ejemplo, de dolarapi.com) y actualiza `exchange_rates`.
- [ ] **Actualización programada** con `pg_cron`, por ejemplo cada 30 minutos. *Hecha la función; falta programarla en el proyecto: SQL en [despliegue.md](despliegue.md#5-cotizaciones-automáticas-cada-30-minutos).*
- [x] **En la app,** reemplazar `REFERENCE_RATES` de [src/lib/currency.ts](../src/lib/currency.ts) por la tabla, guardar el último valor para usarlo sin conexión y mostrar la hora real ("hoy 10:42" / "último guardado").
- [x] **CLP y BRL:** definir la fuente (o calcularlos a través del dólar).

## 6. API pública para cargar gastos

Objetivo: que alguien pueda cargar gastos desde un script, una planilla o una automatización (Zapier, n8n, un bot), sin abrir la app.

### Recomendación: una Edge Function `api` en Supabase, versionada (`/v1`)

- **Por qué no la API automática de Supabase (PostgREST):** expone las tablas tal cual. Cualquier cambio de esquema rompe a los integradores, cargar un gasto requiere tres inserts, y además pide la sesión del usuario (un token que vence cada hora).
- **Por qué no Vercel:** la web se publica como sitio estático (`output: single`). Las Edge Functions quedan al lado de la base y están escritas en TypeScript, así que pueden **reusar `src/lib/balances.ts` y `src/lib/expense.ts`** para dividir igual que la app.

### Autenticación con tokens personales

- [x] **Tabla `api_tokens`:** `id, user_id, name, token_hash, prefix, scopes, last_used_at, revoked_at, created_at`. Se guarda solo el hash (SHA-256); el token se muestra una sola vez al crearlo.
- [x] **Formato:** `cc_live_<aleatorio>`, enviado en `Authorization: Bearer ...`.
- [x] **Permisos (scopes):** `expenses:write`, `expenses:read`, `groups:read`, `settlements:write`.
- [x] **Pantalla en Perfil** ("Integraciones / API") para crear, ver y revocar tokens.
- [x] **Sin clave secreta.** Al final la función `api` usa solo la clave publicable: valida el token y la membresía en funciones de la base (`api_*`, `security definer`), así que no hace falta la service role key. La única que usa la clave secreta es `fetch-rates`, en el servidor.
- [x] **Límite de pedidos:** por ejemplo, 60 por minuto por token.

### Endpoints v1

| Método | Ruta | Qué hace |
| --- | --- | --- |
| `GET` | `/v1/me` | Usuario del token (para probar la conexión) |
| `GET` | `/v1/groups` | Grupos del usuario |
| `GET` | `/v1/groups/{id}/members` | Miembros, con su `id` para usar en los gastos |
| `GET` | `/v1/groups/{id}/expenses?since=` | Gastos del grupo, paginados |
| `POST` | `/v1/groups/{id}/expenses` | **Cargar un gasto** |
| `DELETE` | `/v1/groups/{id}/expenses/{expenseId}` | Borrar un gasto (borrado lógico) |
| `GET` | `/v1/groups/{id}/balances` | Balances y pagos sugeridos |
| `POST` | `/v1/groups/{id}/settlements` | Registrar un pago |

Ejemplo de `POST /v1/groups/{id}/expenses`:

```json
{
  "description": "Nafta",
  "amount": 8400000,
  "currency": "ARS",
  "exchange_rate": null,
  "spent_on": "2026-12-14",
  "category": "transporte",
  "paid_by": { "mem_123": 8400000 },
  "split": { "type": "equal", "members": ["mem_123", "mem_456", "mem_789"] },
  "external_id": "planilla-fila-42"
}
```

- [x] **Montos en centavos (enteros),** como en la base. `paid_by` vacío significa "pagó el dueño del token".
- [x] **Tipos de división:** `equal` (con `members`), `percentage` (`{ id: 33.33 }`), `shares` (`{ id: 2 }`) y `exact` (`{ id: centavos }`). Se calcula con las mismas funciones que la app y se guarda con `create_expense`.
- [x] **Moneda extranjera:** si no mandan `exchange_rate`, se usa la cotización guardada (blue) y la respuesta devuelve cuál se usó.
- [x] **Sin duplicados:** encabezado `Idempotency-Key` o `external_id`. Repetir el mismo pedido devuelve el gasto ya creado, no uno nuevo.
- [x] **Errores claros,** en español y con código: `400 {"error": "split_mismatch", "message": "La división suma $ 90.000 y el total es $ 96.000"}`, además de `401`, `403`, `404`, `409` y `429`.
- [x] **Gastos cargados por API.** Se guardan con `source = 'api'` y la app los marca ("Cargado por API").
- [ ] **Documentación:** especificación OpenAPI (`docs/api/openapi.yaml`) y una página con ejemplos en `curl`. *Hecha la guía con ejemplos: [api.md](api.md). Falta la especificación OpenAPI.*
- [x] **Pruebas** de la función: token inválido, grupo ajeno, división que no suma, pedido repetido.
- [ ] **Más adelante:** webhooks (avisar a una URL cuando se carga un gasto) y permisos por grupo (un token que solo pueda cargar en un grupo).

## 7. Infraestructura y publicación

- [ ] **Entornos:** un proyecto de Supabase para desarrollo y otro para producción, y las variables de entorno en Vercel y en EAS. *Pasos en [despliegue.md](despliegue.md). Falta crear los proyectos y cargar las variables.*
- [x] **Migraciones automáticas:** aplicarlas con `supabase db push` en CI, y las pruebas (`npm test`, typecheck y lint) en cada PR.
- [x] **Edge Functions:** publicarlas con `supabase functions deploy` (`api` y `fetch-rates`).
- [ ] **Copias de seguridad y monitoreo:** revisar el plan de Supabase y los logs de las funciones.
