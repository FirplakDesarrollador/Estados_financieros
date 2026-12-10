import type { Period } from "@/lib/data/estado-costo-mensual";
import { getDetalleCostoMensual } from "@/lib/data/estado-costo-mensual";
import { getDetalleCostoAcumulado } from "@/lib/data/estado-costo-acumulado";
import { getEstadoResultadosMensual } from "@/lib/data/estado-resultados-mensual";
import { getEstadoResultadosAcumulado } from "@/lib/data/estado-resultados-acumulado";
import { DEFAULT_EMPRESA, isConsolidado, type EmpresaId } from "@/lib/companies";
import { nombreMes } from "@/lib/format";
import { fila, fraccion, type ColumnaInforme, type FilaInforme } from "./modelo";

// Estado del Costo de Producción y Ventas con los renglones del informe de Junta.
// Columnas: valor A | % | valor B | % | variación $ | variación %
//
// Los % de MP, M.O.D., CIF, Depreciaciones y Otros CIF son sobre el costo de producción del
// período; los del costo de venta manufacturados y el total, sobre ventas.

// Componentes de un rubro tal como los devuelve getDetalleCosto*: [actual, comparativo].
export type ComponenteCosto = { label: string; a: number; b: number };
export type DatosCosto = {
  colA: { arriba?: string; abajo: string | number };
  colB: { arriba?: string; abajo: string | number };
  rubros: Record<string, ComponenteCosto[]>;
  costoViventta: [number, number];
  ventas: [number, number];
};

export const RUBROS_COSTO = [
  "costo-mp-utilizada", "costo-mod", "cif", "costo-prod-periodo", "costo-prod-proceso",
  "costo-prod-terminado", "costo-prod-disp-venta", "costo-venta-manufacturados",
] as const;

type Acceso = {
  comp: (rubro: string, inicio: string) => [number, number];
  total: (rubro: string) => [number, number];
  d: DatosCosto;
};

type Linea =
  | { tipo: "espacio" }
  | { tipo: "rubro" | "detalle" | "subtotal" | "utilidad"; label: string; valor: (x: Acceso) => [number, number]; pct?: "produccion" | "ventas"; ocultarSiCero?: boolean };

const suma = (a: [number, number], b: [number, number]): [number, number] => [a[0] + b[0], a[1] + b[1]];

const LINEAS: Linea[] = [
  { tipo: "rubro", label: "COSTO DE M.P UTILIZADA", valor: (x) => x.total("costo-mp-utilizada"), pct: "produccion" },
  { tipo: "detalle", label: "Inv Inicial MP", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Inicial MP") },
  { tipo: "detalle", label: "Compras MP", valor: (x) => x.comp("costo-mp-utilizada", "Compras MP") },
  { tipo: "detalle", label: "SS a la MP", valor: (x) => x.comp("costo-mp-utilizada", "SS a la MP") },
  { tipo: "detalle", label: "Retiro MP para Moldes", valor: (x) => x.comp("costo-mp-utilizada", "Retiro MP para Moldes") },
  { tipo: "detalle", label: "Inv Final MP", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Final MP") },
  { tipo: "detalle", label: "Inventario Inicial de productos Comercializados", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Inicial Producto Comercializado") },
  { tipo: "detalle", label: "Compras comercializado", valor: (x) => x.comp("costo-mp-utilizada", "Compras Comercializado") },
  { tipo: "detalle", label: "Inv final pdto comercializado", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Final Producto Comercializado") },
  { tipo: "espacio" },
  { tipo: "rubro", label: "COSTO DE M.O.D", valor: (x) => x.total("costo-mod"), pct: "produccion" },
  { tipo: "detalle", label: "M.O.vinculados", valor: (x) => x.comp("costo-mod", "M.O. Vinculados") },
  { tipo: "detalle", label: "M.O.temporales", valor: (x) => x.comp("costo-mod", "M.O. Temporales") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "M.O.indirecta", valor: (x) => x.comp("cif", "M.O. Indirecta") },
  { tipo: "detalle", label: "Honorarios", valor: (x) => x.comp("cif", "Honorarios") },
  { tipo: "detalle", label: "Impuestos", valor: (x) => x.comp("cif", "Impuestos") },
  { tipo: "detalle", label: "Arrendamiento", valor: (x) => x.comp("cif", "Arrendamiento") },
  { tipo: "detalle", label: "Seguros", valor: (x) => x.comp("cif", "Seguros") },
  { tipo: "detalle", label: "Servicios", valor: (x) => x.comp("cif", "Servicios") },
  { tipo: "detalle", label: "Mantenimiento", valor: (x) => x.comp("cif", "Mantenimiento") },
  { tipo: "detalle", label: "Adecuación", valor: (x) => x.comp("cif", "Adecuación") },
  { tipo: "detalle", label: "Gastos de viaje", valor: (x) => x.comp("cif", "Gastos de Viaje"), ocultarSiCero: true },
  { tipo: "detalle", label: "Depreciaciones", valor: (x) => x.comp("cif", "Depreciación"), pct: "produccion" },
  { tipo: "detalle", label: "Otros CIF", valor: (x) => x.comp("cif", "Otros CIF"), pct: "produccion" },
  { tipo: "rubro", label: "COSTOS INDIRECTOS DE FABRIC.", valor: (x) => x.total("cif"), pct: "produccion" },
  { tipo: "espacio" },
  { tipo: "subtotal", label: "COSTO DE PRODUCCION DEL PERIODO", valor: (x) => x.total("costo-prod-periodo"), pct: "produccion" },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Inventario inicial productos en proceso", valor: (x) => x.comp("costo-prod-proceso", "Inventario Inicial Producto en Proceso") },
  { tipo: "subtotal", label: "COSTO DE PRODUCTOS EN PROCESO", valor: (x) => x.total("costo-prod-proceso") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Inventario final de productos en proceso", valor: (x) => x.comp("costo-prod-terminado", "Inventario Final Producto en Proceso") },
  { tipo: "subtotal", label: "COSTO DE PRODUCTOS TERMINADOS", valor: (x) => x.total("costo-prod-terminado") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Inventario Inicial de productos terminados", valor: (x) => x.comp("costo-prod-disp-venta", "Inventario Inicial Producto Terminado") },
  { tipo: "subtotal", label: "COSTO DE PRODUCTO DISPONIBLE VENTA", valor: (x) => x.total("costo-prod-disp-venta") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Retiro para muestras de venta", valor: (x) => x.comp("costo-venta-manufacturados", "Retiro Muestra Venta") },
  { tipo: "detalle", label: "Traslados de costos", valor: (x) => x.comp("costo-venta-manufacturados", "Traslado de Costos") },
  { tipo: "detalle", label: "Inventario final de productos terminados", valor: (x) => x.comp("costo-venta-manufacturados", "Inventario Final Producto Terminado") },
  { tipo: "subtotal", label: "COSTO DE VENTA MANUFACTURADOS", valor: (x) => x.total("costo-venta-manufacturados"), pct: "ventas" },
  { tipo: "rubro", label: "COSTO DE VENTA VIVENTTA", valor: (x) => x.d.costoViventta, ocultarSiCero: true },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "TOTAL COSTO DE VENTA", valor: (x) => suma(x.total("costo-venta-manufacturados"), x.d.costoViventta), pct: "ventas" },
];

export function columnasCosto(d: DatosCosto): ColumnaInforme[] {
  return [
    { tipo: "miles", ...d.colA },
    { tipo: "pct", abajo: "%" },
    { tipo: "miles", ...d.colB },
    { tipo: "pct", abajo: "%" },
    { tipo: "miles", arriba: "Variación", abajo: "$" },
    { tipo: "pct", abajo: "%" },
  ];
}

export function filasCosto(d: DatosCosto): FilaInforme[] {
  const acc: Acceso = {
    d,
    comp: (rubro, inicio) => {
      const c = (d.rubros[rubro] ?? []).find((x) => x.label.startsWith(inicio));
      return c ? [c.a, c.b] : [0, 0];
    },
    total: (rubro) => (d.rubros[rubro] ?? []).reduce<[number, number]>((t, c) => [t[0] + c.a, t[1] + c.b], [0, 0]),
  };
  const produccion = acc.total("costo-prod-periodo");

  const filas: FilaInforme[] = [];
  for (const l of LINEAS) {
    if (l.tipo === "espacio") { filas.push(fila("espacio")); continue; }
    const [a, b] = l.valor(acc);
    if (l.ocultarSiCero && Math.round(a / 1000) === 0 && Math.round(b / 1000) === 0) continue;

    // Variación solo en rubros, subtotales, totales y renglones con %.
    const conVariacion = l.tipo !== "detalle" || !!l.pct;
    const base = l.pct === "produccion" ? produccion : l.pct === "ventas" ? d.ventas : null;
    filas.push(
      fila(l.tipo, l.label, [
        a, base ? fraccion(a, base[0]) : null,
        b, base ? fraccion(b, base[1]) : null,
        conVariacion ? a - b : null, conVariacion ? fraccion(a - b, b) : null,
      ]),
    );
  }
  return filas;
}

// Datos de un bloque del costo (mensual: mes vs mes anterior; acumulado: año vs año anterior).
// En el consolidado la cadena de producción es la de Firplak (Viventta no fabrica). Igual que el
// informe de Junta, el TOTAL COSTO DE VENTA es solo el costo manufacturado: el de Viventta va en
// el Estado de Resultados.
export async function cargarCosto(cur: Period, empresa: EmpresaId = DEFAULT_EMPRESA, tipo: "mensual" | "acumulado"): Promise<DatosCosto> {
  const empresaCadena = isConsolidado(empresa) ? DEFAULT_EMPRESA : empresa;
  if (tipo === "mensual") {
    const [det, res] = await Promise.all([
      Promise.all(RUBROS_COSTO.map((r) => getDetalleCostoMensual(cur, r, empresaCadena))),
      getEstadoResultadosMensual(cur, empresa),
    ]);
    const pm = det[0].periodoAnterior;
    return {
      colA: { arriba: nombreMes(cur.mes), abajo: cur.anio },
      colB: { arriba: nombreMes(pm.mes), abajo: pm.anio },
      rubros: Object.fromEntries(RUBROS_COSTO.map((r, i) => [r, det[i].componentes.map((c) => ({ label: c.label, a: c.actual, b: c.mesAnterior }))])),
      costoViventta: [0, 0],
      ventas: [res.valores.actual.totalVentasNetas, res.valores.anterior.totalVentasNetas],
    };
  }
  const [det, res] = await Promise.all([
    Promise.all(RUBROS_COSTO.map((r) => getDetalleCostoAcumulado(cur, r, empresaCadena))),
    getEstadoResultadosAcumulado(cur, empresa),
  ]);
  return {
    colA: { arriba: `A ${nombreMes(cur.mes)}`, abajo: cur.anio },
    colB: { arriba: `A ${nombreMes(cur.mes)}`, abajo: cur.anio - 1 },
    rubros: Object.fromEntries(RUBROS_COSTO.map((r, i) => [r, det[i].componentes.map((c) => ({ label: c.label, a: c.actual, b: c.anioAnterior }))])),
    costoViventta: [0, 0],
    ventas: [res.valores.actual.totalVentasNetas, res.valores.anterior.totalVentasNetas],
  };
}

// Barras del resumen: costo de producción, costo de venta manufacturados y total.
export function resumenCosto(filas: FilaInforme[]) {
  const NOMBRES: Record<string, string> = {
    "COSTO DE PRODUCCION DEL PERIODO": "C. Prod Periodo",
    "COSTO DE VENTA MANUFACTURADOS": "C. Venta Manufac.",
    "TOTAL COSTO DE VENTA": "Total Costo Venta",
  };
  return filas
    .filter((f) => NOMBRES[f.label])
    .map((f) => ({ name: NOMBRES[f.label], actual: f.celdas[0] ?? 0, anterior: f.celdas[2] ?? 0 }));
}
