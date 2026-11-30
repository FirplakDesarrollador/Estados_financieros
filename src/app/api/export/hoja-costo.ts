import * as XLSX from "xlsx-js-style";

// Hoja "P5 Estado del costo" con el formato del informe de Junta: un bloque
// acumulado (año actual vs año anterior) y debajo un bloque mensual (mes actual
// vs mes anterior). Columnas: B concepto | C valor 1 | D % | E valor 2 | F % |
// G variación | H %. Valores en miles de pesos.
//
// Los % de MP, M.O.D., CIF, Depreciaciones y Otros CIF son sobre el costo de
// producción del período; el % del costo de venta manufacturados es sobre ventas.

// Componentes de un rubro tal como los devuelve getDetalleCosto*: [actual, comparativo].
export type ComponenteCosto = { label: string; a: number; b: number };
export type DatosBloqueCosto = {
  titulo: string; // "A Octubre 2026" / "Octubre"
  colA: string | number;
  colB: string | number;
  anioFila?: [number, number]; // fila de años bajo los meses (bloque mensual)
  rubros: Record<string, ComponenteCosto[]>;
  costoViventta: [number, number];
  ventas: [number, number];
};

type Linea =
  | { tipo: "espacio" }
  | { tipo: "rubro" | "detalle" | "subtotal" | "total"; label: string; valor: (d: Acceso) => [number, number]; pct?: "produccion" | "ventas"; fondoInv?: boolean; ocultarSiCero?: boolean };

type Acceso = {
  comp: (rubro: string, inicio: string) => [number, number];
  total: (rubro: string) => [number, number];
  d: DatosBloqueCosto;
};

const suma = (a: [number, number], b: [number, number]): [number, number] => [a[0] + b[0], a[1] + b[1]];

const LINEAS: Linea[] = [
  { tipo: "rubro", label: "COSTO DE M.P UTILIZADA", valor: (x) => x.total("costo-mp-utilizada"), pct: "produccion" },
  { tipo: "detalle", label: "Inv Inicial MP", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Inicial MP"), fondoInv: true },
  { tipo: "detalle", label: "Compras MP", valor: (x) => x.comp("costo-mp-utilizada", "Compras MP") },
  { tipo: "detalle", label: "SS a la MP", valor: (x) => x.comp("costo-mp-utilizada", "SS a la MP") },
  { tipo: "detalle", label: "Retiro MP para Moldes", valor: (x) => x.comp("costo-mp-utilizada", "Retiro MP para Moldes") },
  { tipo: "detalle", label: "Inv Final MP", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Final MP") },
  { tipo: "detalle", label: "Inventario Inicial de productos Comercializados", valor: (x) => x.comp("costo-mp-utilizada", "Inventario Inicial Producto Comercializado"), fondoInv: true },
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
  { tipo: "detalle", label: "Inventario inicial productos en proceso", valor: (x) => x.comp("costo-prod-proceso", "Inventario Inicial Producto en Proceso"), fondoInv: true },
  { tipo: "subtotal", label: "COSTO DE PRODUCTOS EN PROCESO", valor: (x) => x.total("costo-prod-proceso") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Inventario final de productos en proceso", valor: (x) => x.comp("costo-prod-terminado", "Inventario Final Producto en Proceso") },
  { tipo: "subtotal", label: "COSTO DE PRODUCTOS TERMINADOS", valor: (x) => x.total("costo-prod-terminado") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Inventario Inicial de productos terminados", valor: (x) => x.comp("costo-prod-disp-venta", "Inventario Inicial Producto Terminado"), fondoInv: true },
  { tipo: "subtotal", label: "COSTO DE PRODUCTO DISPONIBLE VENTA", valor: (x) => x.total("costo-prod-disp-venta") },
  { tipo: "espacio" },
  { tipo: "detalle", label: "Retiro para muestras de venta", valor: (x) => x.comp("costo-venta-manufacturados", "Retiro Muestra Venta") },
  { tipo: "detalle", label: "Traslados de costos", valor: (x) => x.comp("costo-venta-manufacturados", "Traslado de Costos") },
  { tipo: "detalle", label: "Inventario final de productos terminados", valor: (x) => x.comp("costo-venta-manufacturados", "Inventario Final Producto Terminado") },
  { tipo: "subtotal", label: "COSTO DE VENTA MANUFACTURADOS", valor: (x) => x.total("costo-venta-manufacturados"), pct: "ventas" },
  { tipo: "detalle", label: "COSTO DE VENTA VIVENTTA", valor: (x) => x.d.costoViventta, ocultarSiCero: true },
  { tipo: "espacio" },
  { tipo: "total", label: "TOTAL COSTO DE VENTA", valor: (x) => suma(x.total("costo-venta-manufacturados"), x.d.costoViventta), pct: "ventas" },
];

const FMT_MILES = "#,##0;-#,##0;-";
const FMT_PCT = "0%;-0%;-";
const GRIS = "64748B";
const B = 1, Cc = 2, D = 3, E = 4, F = 5, G = 6, H = 7;

function escribirBloque(ws: XLSX.WorkSheet, fila0: number, titulo: string, d: DatosBloqueCosto): number {
  const set = (r: number, c: number, v: string | number, z?: string, s?: Record<string, unknown>) => {
    ws[XLSX.utils.encode_cell({ r, c })] = { v, t: typeof v === "number" ? "n" : "s", ...(z ? { z } : {}), ...(s ? { s } : {}) };
  };
  const acc: Acceso = {
    d,
    comp: (rubro, inicio) => {
      const c = (d.rubros[rubro] ?? []).find((x) => x.label.startsWith(inicio));
      return c ? [c.a, c.b] : [0, 0];
    },
    total: (rubro) => (d.rubros[rubro] ?? []).reduce<[number, number]>((t, c) => [t[0] + c.a, t[1] + c.b], [0, 0]),
  };
  const produccion = acc.total("costo-prod-periodo");

  // Títulos
  const centro = { horizontal: "center" };
  set(fila0, B, titulo, undefined, { font: { bold: true, sz: 12 }, alignment: centro });
  set(fila0 + 1, B, "COMPARATIVO", undefined, { font: { bold: true }, alignment: centro });
  set(fila0 + 2, B, "Cifras en miles de pesos", undefined, { font: { italic: true }, alignment: centro });
  ws["!merges"]!.push(...[0, 1, 2].map((i) => ({ s: { r: fila0 + i, c: B }, e: { r: fila0 + i, c: H } })));

  // Encabezado de columnas
  const enc = { font: { bold: true }, alignment: { horizontal: "center" } };
  const encB = { ...enc, border: { bottom: { style: "thin", color: { rgb: GRIS } } } };
  let r = fila0 + 4;
  set(r, B, d.titulo, undefined, { font: { bold: true } });
  set(r, Cc, d.colA, typeof d.colA === "number" ? "0" : undefined, d.anioFila ? enc : encB);
  set(r, D, "%", undefined, d.anioFila ? enc : encB);
  set(r, E, d.colB, typeof d.colB === "number" ? "0" : undefined, d.anioFila ? enc : encB);
  set(r, F, "%", undefined, d.anioFila ? enc : encB);
  set(r, G, "VARIACION", undefined, d.anioFila ? enc : encB);
  set(r, H, "%", undefined, d.anioFila ? enc : encB);
  if (d.anioFila) {
    r++;
    set(r, Cc, d.anioFila[0], "0", encB);
    set(r, D, "", undefined, encB);
    set(r, E, d.anioFila[1], "0", encB);
    set(r, F, "", undefined, encB);
    set(r, G, "$", undefined, encB);
    set(r, H, "", undefined, encB);
  }
  r += 2;

  for (const l of LINEAS) {
    if (l.tipo === "espacio") { r++; continue; }
    const [a, b] = l.valor(acc);
    if (l.ocultarSiCero && Math.round(a / 1000) === 0 && Math.round(b / 1000) === 0) continue;

    const negrilla = l.tipo !== "detalle" || l.label === l.label.toUpperCase();
    const fondo =
      l.tipo === "total" ? { fill: { patternType: "solid", fgColor: { rgb: "E2E8F0" } } }
      : l.fondoInv ? { fill: { patternType: "solid", fgColor: { rgb: "FFF2CC" } } }
      : {};
    const borde =
      l.tipo === "subtotal" ? { border: { top: { style: "thin", color: { rgb: GRIS } } } }
      : l.tipo === "total" ? { border: { top: { style: "thin", color: { rgb: GRIS } }, bottom: { style: "double", color: { rgb: GRIS } } } }
      : {};
    const sNum = { font: { bold: negrilla }, ...fondo, ...borde };
    const sPct = { font: { bold: negrilla, italic: true, color: { rgb: "475569" } }, ...borde };

    set(r, B, l.label, undefined, { font: { bold: negrilla }, ...(l.tipo === "detalle" && !negrilla ? { alignment: { indent: 1 } } : {}) });
    set(r, Cc, Math.round(a / 1000), FMT_MILES, sNum);
    set(r, E, Math.round(b / 1000), FMT_MILES, sNum);
    if (l.tipo !== "detalle" || l.pct) {
      set(r, G, Math.round((a - b) / 1000), FMT_MILES, sNum);
      if (b !== 0) set(r, H, (a - b) / b, FMT_PCT, sPct);
    }
    if (l.pct) {
      const base = l.pct === "produccion" ? produccion : d.ventas;
      if (base[0] !== 0) set(r, D, a / base[0], FMT_PCT, sPct);
      if (base[1] !== 0) set(r, F, b / base[1], FMT_PCT, sPct);
    }
    r++;
  }
  return r;
}

export function buildHojaCosto(acumulado: DatosBloqueCosto, mensual: DatosBloqueCosto): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = { "!merges": [] };
  const fin = escribirBloque(ws, 0, "ESTADO DEL COSTO DE PRODUCCION Y VENTAS", acumulado);
  const finMensual = escribirBloque(ws, fin + 3, "ESTADO DEL COSTO DE PRODUCCION Y VENTAS MENSUAL", mensual);
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: finMensual, c: H } });
  ws["!cols"] = [{ wch: 2 }, { wch: 46 }, { wch: 13 }, { wch: 8 }, { wch: 13 }, { wch: 8 }, { wch: 13 }, { wch: 8 }];
  return ws;
}
