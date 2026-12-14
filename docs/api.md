# API de Cuentas Claras (v1)

Cargá gastos, consultá balances y registrá pagos desde cualquier lado: una planilla, un bot, un script o una automatización (Zapier, n8n, Make).

## Primeros pasos

1. En la app, entrá a **Perfil → Integraciones (API)** y creá un token. Elegí los permisos que necesitás.
2. Copiá el token (`cc_live_...`). Se muestra una sola vez.
3. Mandalo en cada pedido, en el encabezado `Authorization`:

```bash
export CC_API="https://<proyecto>.supabase.co/functions/v1/api/v1"
export CC_TOKEN="cc_live_..."

curl "$CC_API/me" -H "Authorization: Bearer $CC_TOKEN"
```

## Reglas generales

- **Montos en centavos, enteros.** $ 84.000 es `8400000`; US$ 480 es `48000`.
- **Fechas** en formato `YYYY-MM-DD`.
- **Personas:** se identifican por su `member_id` dentro de cada grupo. Lo obtenés con `GET /groups/{id}/members`.
- **Límite:** 60 pedidos por minuto por token. Si te pasás, recibís `429`.
- **Errores:** siempre con este formato, y el mensaje en español:

```json
{ "error": "split_mismatch", "message": "split.amounts suma 9000000 y amount es 9600000." }
```

| Estado | `error` | Cuándo |
| --- | --- | --- |
| 400 | `invalid_request`, `invalid_member`, `split_mismatch`, `payers_mismatch`, `missing_rate`, `exceeds_debt`, `nothing_owed`, ... | Datos inválidos |
| 401 | `invalid_token` | Falta el token, es inválido o fue revocado |
| 403 | `insufficient_scope` | El token no tiene el permiso necesario |
| 404 | `not_found` | El grupo o el gasto no existen, o no sos miembro |
| 409 | `conflict` | Conflicto (por ejemplo, un nombre repetido) |
| 429 | `rate_limited` | Más de 60 pedidos por minuto |

## Permisos de los tokens

| Permiso | Habilita |
| --- | --- |
| `groups:read` | `GET /groups`, `GET /groups/{id}`, `GET /groups/{id}/members` |
| `expenses:read` | `GET /groups/{id}/expenses`, `GET /groups/{id}/balances` |
| `expenses:write` | `POST` y `DELETE` de gastos |
| `settlements:write` | `POST /groups/{id}/settlements` |

## Endpoints

### `GET /me`
Quién es el dueño del token y qué permisos tiene.

### `GET /groups`
Tus grupos. Cada uno trae `my_member_id`, que es tu id en ese grupo.

### `GET /groups/{id}/members`
Los miembros del grupo: `id`, `display_name`, `is_guest` (sin cuenta), `is_me` y `role`.

### `POST /groups/{id}/expenses`
Carga un gasto. Responde `201` con el gasto creado.

| Campo | Obligatorio | Descripción |
| --- | --- | --- |
| `description` | sí | Hasta 200 caracteres |
| `amount` | sí | Total en centavos de `currency` |
| `split` | sí | Cómo se divide (ver abajo) |
| `currency` | no | `ARS`, `USD`, `CLP` o `BRL`. Por defecto, la moneda del grupo |
| `exchange_rate` | no | Unidades de la moneda del grupo por 1 unidad de `currency`. Si no lo mandás, se usa la cotización guardada |
| `rate_kind` | no | Para dólares: `blue` (por defecto) u `oficial` |
| `paid_by` | no | `{ "member_id": centavos }` en `currency`. Por defecto pagó el dueño del token |
| `category` | no | `transporte`, `alojamiento`, `super`, `bebidas`, `comida`, `salidas` u `otros` |
| `spent_on` | no | Fecha del gasto. Por defecto, hoy |
| `external_id` | no | Tu id para este gasto (ver "Reintentos sin duplicar") |

Formas de dividir (`split`):

```jsonc
{ "type": "equal" }                                         // entre todos
{ "type": "equal", "members": ["<id>", "<id>"] }            // entre algunos
{ "type": "percentage", "percentages": { "<id>": 50, "<id>": 50 } }  // tienen que sumar 100
{ "type": "shares", "shares": { "<id>": 1, "<id>": 2 } }    // por partes (una pareja = 2)
{ "type": "exact", "amounts": { "<id>": 4000000, "<id>": 4400000 } } // centavos; tienen que sumar amount
```

Ejemplo: nafta de $ 84.000 que pagaste vos, entre todos.

```bash
curl -X POST "$CC_API/groups/$GRUPO/expenses" \
  -H "Authorization: Bearer $CC_TOKEN" -H "Content-Type: application/json" \
  -d '{ "description": "Nafta", "amount": 8400000, "category": "transporte", "split": { "type": "equal" } }'
```

Ejemplo: cabaña de US$ 480 que pagó Sofía, con el dólar blue guardado.

```bash
curl -X POST "$CC_API/groups/$GRUPO/expenses" \
  -H "Authorization: Bearer $CC_TOKEN" -H "Content-Type: application/json" \
  -d '{ "description": "Cabaña", "amount": 48000, "currency": "USD",
        "paid_by": { "'$SOFIA'": 48000 }, "split": { "type": "equal" } }'
```

La respuesta incluye `base_amount` (el total en la moneda del grupo), `paid_by` y `split` ya convertidos, y `rate_source`.

#### Reintentos sin duplicar

Mandá `external_id` en el cuerpo, o el encabezado `Idempotency-Key`. Si repetís el pedido con el mismo valor, la API no crea otro gasto: responde `200` con el que ya existe. Sirve para reintentar ante un corte de conexión, o para sincronizar una planilla fila por fila (`"external_id": "fila-42"`).

### `GET /groups/{id}/expenses?limit=50&before=<created_at>`
Los gastos del grupo, el más nuevo primero (máximo 100 por página). Para la página siguiente, mandá en `before` el valor `next_before` de la respuesta.

### `DELETE /groups/{id}/expenses/{expense_id}`
Borra un gasto. Responde `204`.

### `GET /groups/{id}/balances`
El balance de cada miembro en la moneda del grupo (`net` positivo: le deben; negativo: debe) y los pagos sugeridos (`transfers`), simplificados para que haya la menor cantidad de transferencias.

### `POST /groups/{id}/settlements`
Registra un pago entre dos miembros. No puede superar la deuda actual.

```bash
curl -X POST "$CC_API/groups/$GRUPO/settlements" \
  -H "Authorization: Bearer $CC_TOKEN" -H "Content-Type: application/json" \
  -d '{ "from": "<member_id>", "to": "<member_id>", "amount": 1500000, "method": "transfer" }'
```

## Seguridad

- El token da acceso a tus grupos: tratalo como una contraseña. Si se filtra, revocalo desde la app.
- La base guarda solo un hash del token, no el token en sí.
- Cada pedido se valida en la base: un token solo ve y modifica los grupos de los que su dueño es miembro.
