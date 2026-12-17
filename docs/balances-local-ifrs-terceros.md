# Balance Local, IFRS y de terceros — contexto para crear las páginas

Estado al 2026-12-17. Los datos y los endpoints están en producción y validados. Las páginas ya existen: los módulos Local vs IFRS y Validación cuentas x tercero (Mateo, 2026-12-11 a 2026-12-16). Este documento explica de dónde salen los datos y cómo se calculan. El 2026-12-17 cambió la regla de los asientos sin área de valoración (ver Reglas de negocio).

## Qué hay ya en `main` (trabajo de la rama `Milton`)

1. **Fuente de datos: Reporting API, no Supabase.** Los estados financieros leen el balance mensual y las cuentas 14/74 de la Reporting API (`src/lib/reporting-api.ts`). Firplak y Viventta salen de SAP (`Firplak_SA` y `DBViventta`) a tablas de `Planos_Symphony` que cargan jobs del SQL Server Agent (5:00). `src/lib/data/fuente.ts` traduce los `where` de cada módulo a filtros en memoria.
2. **Botón "Actualizar datos"** (`src/components/actualizar-datos-button.tsx`, ruta `src/app/api/actualizar/route.ts`). Cualquier usuario con sesión pide una recarga: la API deja una solicitud en cola y el job "BI - Estados financieros solicitudes app" la atiende en menos de un minuto (unos 45 s en total). Al terminar, la ruta vacía la caché y guarda la cookie `ef_datos`. La versión de esa cookie va en la clave de caché, así que ese usuario ve los datos nuevos aunque otra instancia de Vercel tenga los viejos. **Este botón ya recarga también las tablas de los balances Local, IFRS y de terceros.**

## Los tres reportes

Son los queries de Contabilidad "Balance Local", "Balance IFRS" y "Balance de terceros". Para un rango de fechas cualquiera, cada fila trae:

| Columna | Campo JSON | Cálculo |
|---|---|---|
| Saldo inicial | `openingBalance` | Débito − crédito de todo lo anterior a `fechaDesde` |
| Débito | `debit` | Entre `fechaDesde` y `fechaHasta`, inclusive |
| Crédito | `credit` | Igual |
| Movimiento | `periodMovement` | `debit − credit` |
| Saldo final | `closingBalance` | `openingBalance + periodMovement` |

Solo vienen filas con saldo inicial, débito o crédito distinto de cero, como en los queries originales.

**Reglas de negocio** (las aplica el SP; la app no tiene que repetirlas):

- **Local:** asientos con `U_HBT_AreVal` = `Local` o `Comun`, o sin área y `U_OK1_IFRS` distinto de `I`.
- **IFRS:** `U_HBT_AreVal` = `IFRS` o `Comun`, o sin área y `U_OK1_IFRS` distinto de `L`.
- Es decir, sin área: `L` es Local, `I` es IFRS, y `C`, vacío, NULL u otro valor cuenta como **Común** (en los dos libros, como el balance de SAP). Lo mismo si la base no tiene la columna `U_OK1_IFRS` (Viventta). Cambio del 2026-12-17: antes los asientos sin área y sin `L`/`I`/`C` no entraban en ningún libro. En Firplak eran 5.550 asientos de 2012 a 2024, así que cambió el **saldo inicial** de 259 cuentas, pero no los movimientos de 2026. Ahora el saldo inicial de las cuentas de resultado (clases 4 a 7) arranca en 0, salvo un residuo de ±3.600.250,12 entre las clases 4 y 5 en Local (pendiente de revisar).
- **Terceros:** suma **todas** las áreas de valoración (es intencional, así es el query original). Solo proveedores (`CardType = 'S'`). El tercero es `U_HBT_Tercero` o, si está vacío, `ShortName` (solo líneas con tercero o con `ShortName` distinto de la cuenta).
- La fecha es la del asiento (`OJDT.RefDate`).

## Endpoints

Base y token: los mismos `REPORTING_API_URL` y `REPORTING_API_TOKEN` que ya usa la app. Todo se llama desde el servidor.

### `GET /api/v1/balance-area`

| Parámetro | Obligatorio | Valores |
|---|---|---|
| `area` | sí | `local` o `ifrs` |
| `fechaDesde`, `fechaHasta` | sí | `AAAA-MM-DD`, `fechaDesde <= fechaHasta` |
| `empresa` | no | `firplak` (por defecto) o `viventta` |
| `cuenta` | no | prefijo numérico (`11`, `2205`…) |
| `search` | no | texto en código o nombre de la cuenta |

Sin paginación: trae todas las cuentas (unas 780 en Firplak para un año, en menos de 1,5 s).

```ts
type PeriodTotals = { openingBalance: number; debit: number; credit: number; periodMovement: number; closingBalance: number };

type BalanceAreaResponse = {
  company: "Firplak" | "Viventta";
  area: "local" | "ifrs";
  period: { from: string; to: string };
  rows: Array<{ account: string; name: string } & PeriodTotals>; // ordenadas por cuenta
  summary: PeriodTotals & { rows: number };
  loadedAt: string | null; // última carga, ISO con desfase de Colombia
  source: "sql-server";
  updatedAt: string;
};
```

Las cuentas vienen a nivel de cuenta auxiliar (8 dígitos), sin niveles agrupados. Si la página necesita subtotales por clase o grupo (1, 11, 1105…), hay que sumarlos en la app por prefijo, o pedir a la API con `cuenta=`.

### `GET /api/v1/balance-terceros`

| Parámetro | Obligatorio | Valores |
|---|---|---|
| `fechaDesde`, `fechaHasta` | sí | como arriba |
| `empresa` | no | `firplak` o `viventta` |
| `cuenta` | no | prefijo numérico |
| `tercero` | no | código exacto del tercero (`code`) |
| `grupo` | no | nombre exacto del grupo (de `filterOptions.groups`) |
| `search` | no | nombre, código o NIT del tercero, o código o nombre de la cuenta |
| `page`, `pageSize` | no | `pageSize` 1000 por defecto y como máximo (`REPORTING_MAX_PAGE_SIZE`) |

```ts
type BalanceTercerosResponse = {
  company: "Firplak" | "Viventta";
  period: { from: string; to: string };
  rows: Array<{
    account: string; accountName: string;
    code: string; nit: string | null; name: string; group: string | null;
  } & PeriodTotals>; // ordenadas por cuenta, nombre del tercero y código
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  summary: PeriodTotals & {
    rows: number;
    byAccount: Array<{ account: string; name: string; rows: number } & PeriodTotals>; // todo el filtro, no solo la página
  };
  filterOptions: { groups: string[] }; // Empleados, Proveedor Exterior, Proveedor Nacional, Proveedor Servicios, Proveedor Transporte
  loadedAt: string | null;
  source: "sql-server";
  updatedAt: string;
};
```

Firplak tiene unas **33.500 filas** (cuenta × tercero) para un año, así que no se puede traer todo de una vez. Propuesta: mostrar primero `summary.byAccount` (una fila por cuenta, ~850) y al abrir una cuenta pedir `cuenta=<cuenta>` con paginación. Los filtros `grupo`, `tercero` y `search` se aplican antes de los totales, así que `summary` siempre corresponde al filtro.

Las dos rutas responden 400 con `{ error }` si falta un parámetro obligatorio o no es válido.

## Cómo integrarlo en la app

- **Cliente:** agregar `getBalanceArea(...)` y `getBalanceTerceros(...)` en `src/lib/reporting-api.ts` con el mismo patrón que `getBalanceMes`: `apiGet` (turnos y reintento), `memorizado` y `versionDatos()` en la clave de caché. Sin la versión en la clave, el botón "Actualizar datos" no refresca estas páginas.
- **Empresa:** el selector usa `firplak` y `empresa2` → `viventta` (mapa `EMPRESA_API` en `src/lib/data/fuente.ts`). **Consolidado:** la API no lo tiene. En Local/IFRS se puede sumar por cuenta. En terceros, los proveedores de cada empresa son distintos, así que conviene mostrar las dos empresas por separado u ocultar Consolidado.
- **Periodo:** estos reportes son por rango de fechas, no por año/mes como `PeriodoSelector`. Opciones: un selector de fechas nuevo, o reutilizar año/mes con desde = 1 de enero (o el 1 del mes) y hasta = último día del mes.
- **Menú:** agregar las secciones en `SECCIONES` de `src/components/main-nav.tsx`. `PageShell` ya incluye el botón "Actualizar datos".
- **Signos:** en el resultado, débito − crédito es positivo para cuentas débito (activos, gastos) y negativo para cuentas crédito (pasivos, patrimonio, ingresos). En Local e IFRS, el total del saldo inicial y del saldo final de todas las cuentas da 0 (partida doble). En terceros no da 0, porque solo incluye las líneas con tercero proveedor.
- **Formato:** `formatPesos` / `formatMiles` de `src/lib/format.ts`.

## Cifras para validar las páginas

Firplak, `fechaDesde=2026-01-01`, `fechaHasta=2026-11-30`, con la carga del 2026-12-17 (después de la regla Común). Las cifras crecen un poco con cada carga si Contabilidad registra asientos con fecha dentro del rango:

| Reporte | Filas | Débito | Crédito | Saldo inicial total |
|---|---|---|---|---|
| Local | 719 cuentas | 672.138.133.025,44 | 672.138.133.025,44 | 0 |
| IFRS | 721 cuentas | 672.207.540.820,26 | 672.207.540.820,26 | 0 |
| Terceros | 33.535 filas, 850 cuentas | 350.934.241.679,87 | 377.424.873.654,95 | −273.589.936.870,41 |

Saldo inicial al 2026-01-01 por clase: 1 Activo 24.077.193.138,18 en Local y 24.537.365.703,61 en IFRS; 2 Pasivo −19.408.786.965,57 en Local y −19.297.326.793,42 en IFRS; 3 Patrimonio −4.668.406.172,61 en Local y −5.240.038.910,19 en IFRS; clases 4 a 7 en 0 (Local: ±3.600.250,12 en las clases 4 y 5).

Viventta, mismo rango: Local e IFRS con 87 cuentas, D = C = 1.674.706.792,04; terceros con 156 filas y 74 cuentas, D 652.060.361,21, C 619.715.075,75.

Para comparar con SAP: `07_validacion_balances_area_terceros.sql` (Indicadores_Firplak) ya usa la regla Común. El query original de Contabilidad da otro saldo inicial, porque deja por fuera los asientos sin área.

## Dónde está cada cosa

| Pieza | Ubicación |
|---|---|
| Tablas y SP (`Informe_mov_area_diario`, `Informe_mov_terceros_diario`, `Informe_terceros`, `Informe_cuentas_contables`, `sp_Actualizar_Informe_balance_areas`) | `sql/estados-financieros/06_balances_area_terceros.sql`, repositorio Indicadores_Firplak (PR #34) |
| Validación contra SAP (con la regla Común) | `sql/estados-financieros/07_validacion_balances_area_terceros.sql`, mismo repositorio |
| Impacto de los asientos sin área | `sql/estados-financieros/08_impacto_asientos_sin_area.sql`, mismo repositorio (PR #44) |
| Endpoints | `src/estados-financieros.ts` y `src/server.ts` de firplak-reporting-api (PR #14, mergeado y desplegado); documentados en su README |
| Reglas y bitácora | `llm-wiki/proyectos/estados-financieros.md` de Indicadores_Firplak |

**Cargas:** el SP es el paso 3 de los dos jobs de Estados Financieros (el incremental, que recarga los últimos 7 días, y el de carga completa) y también corre con el botón "Actualizar datos". Ojo: si se vuelve a ejecutar el script `05_actualizacion_desde_app.sql`, el botón deja de recargar estas tablas; después hay que correr la sección 3 del `06`.
