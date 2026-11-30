import * as XLSX from "xlsx-js-style";
import type { ValoresResultado } from "@/lib/data/estado-resultados-mensual";

// Hojas "P3 EdeR mensual" y "P4 EdeR acumulado" con el formato del informe de Junta.
//
// Columnas (D y E ocultas, igual que el archivo base):
//   B código | C concepto | F período 1 | G % ventas | H período 2 | I % ventas |
//   J variación 1 vs 2 | K % | L período 3 | M % ventas | N variación 1 vs 3 | O %
// Valores en miles de pesos.

type V = ValoresResultado;

type Linea =
  | { tipo: "seccion"; label: string }
  | { tipo: "espacio" }
  | { tipo: "detalle" | "total" | "utilidad"; codigo?: string; label: string; valor: (v: V) => number };

const LINEAS: Linea[] = [
  { tipo: "seccion", label: "VENTAS" },
  { tipo: "detalle", codigo: "4120-4135", label: "Nacionales", valor: (v) => v.ventasNacionales },
  { tipo: "detalle", codigo: "4120-4135-4205", label: "Exportaciones", valor: (v) => v.ventasExportaciones },
  { tipo: "detalle", codigo: "4235", label: "Servicios", valor: (v) => v.ventasServicios },
  { tipo: "detalle", codigo: "4205", label: "De materia prima", valor: (v) => v.ventasMP },
  { tipo: "detalle", codigo: "4175-4275", label: "Devoluciones", valor: (v) => v.devolucionesFirplak },
  { tipo: "detalle", codigo: "5305", label: "Descuentos financieros", valor: (v) => v.descuentosFinancierosVentas },
  { tipo: "detalle", codigo: "4235", label: "Viventta", valor: (v) => v.ventasViventta + v.devolucionesViventta },
  { tipo: "total", label: "TOTAL VENTAS NETAS", valor: (v) => v.totalVentasNetas },
  { tipo: "espacio" },
  { tipo: "detalle", codigo: "6120-6135", label: "Costo de productos vendidos", valor: (v) => v.costoFirplak },
  { tipo: "detalle", label: "Costo Viventta", valor: (v) => v.costoViventta },
  { tipo: "detalle", label: "Descuentos financieros aprovechados", valor: (v) => v.descuentosFinancierosAprovechados },
  { tipo: "total", label: "TOTAL COSTO DE VENTAS", valor: (v) => v.totalCostoVentas },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "UTILIDAD BRUTA EN VENTAS", valor: (v) => v.utilidadBrutaVentas },
  { tipo: "espacio" },
  { tipo: "seccion", label: "GASTOS OPERATIVOS" },
  { tipo: "detalle", codigo: "51", label: "Administración", valor: (v) => v.gastosAdministracionFirplak },
  { tipo: "detalle", codigo: "52", label: "Ventas", valor: (v) => v.gastosVentasFirplak },
  { tipo: "detalle", codigo: "51", label: "Viventta", valor: (v) => v.gastosAdministracionViventta },
  { tipo: "detalle", codigo: "52", label: "Viventta", valor: (v) => v.gastosVentasViventta },
  { tipo: "detalle", codigo: "4210", label: "Descuentos Comerciales", valor: (v) => v.descuentosCom },
  { tipo: "total", label: "TOTAL GASTOS OPERATIVOS", valor: (v) => v.gastosOperativos },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "UTILIDAD OPERACIONAL", valor: (v) => v.utilidadOperacional },
  { tipo: "espacio" },
  { tipo: "seccion", label: "GASTOS NO OPERATIVOS" },
  { tipo: "detalle", codigo: "530505", label: "Gastos bancarios", valor: (v) => v.gastosBancarios },
  { tipo: "detalle", codigo: "530515", label: "Comisiones", valor: (v) => v.gastosComisiones },
  { tipo: "detalle", codigo: "530520", label: "Intereses", valor: (v) => v.gastosIntereses },
  { tipo: "detalle", codigo: "530525", label: "Diferencia en cambio", valor: (v) => v.gastosDifCambio },
  { tipo: "detalle", codigo: "530595", label: "Otros Gastos Financieros- Cobertura TC", valor: (v) => v.otrosGastosFinancieros },
  { tipo: "detalle", codigo: "531010", label: "Pérdida en retiro bienes", valor: (v) => v.perdidaRetiroBienes },
  { tipo: "detalle", codigo: "5115", label: "Contribución especial 4*1000", valor: (v) => v.contribucion4x1000 },
  { tipo: "detalle", codigo: "5315", label: "Impuestos asumidos", valor: (v) => v.impuestosAsumidos },
  { tipo: "detalle", codigo: "5395", label: "Gastos extraordinarios", valor: (v) => v.gastosExtraordinarios },
  { tipo: "detalle", codigo: "5299", label: "Provisión cartera", valor: (v) => v.provisionCartera },
  { tipo: "total", label: "TOTAL GASTOS NO OPERATIVOS", valor: (v) => v.gastosNoOperativos },
  { tipo: "espacio" },
  { tipo: "seccion", label: "INGRESOS NO OPERATIVOS" },
  { tipo: "detalle", codigo: "421005", label: "Intereses", valor: (v) => v.ingrIntereses },
  { tipo: "detalle", codigo: "421020", label: "Diferencia en cambio", valor: (v) => v.ingrDifCambio },
  { tipo: "detalle", codigo: "4210", label: "Cobertura TC", valor: (v) => v.ingrCoberturaTC },
  { tipo: "detalle", codigo: "4220", label: "Arrendamientos", valor: (v) => v.ingrArrendamientos },
  { tipo: "detalle", codigo: "4225", label: "Comisiones", valor: (v) => v.ingrComisiones },
  { tipo: "detalle", codigo: "4235", label: "Fletes", valor: (v) => v.ingrFletes },
  { tipo: "detalle", codigo: "4245", label: "Utilidad vta PPE", valor: (v) => v.ingrUtilidadPPE },
  { tipo: "detalle", codigo: "4250", label: "Recuperaciones", valor: (v) => v.ingrRecuperaciones },
  { tipo: "detalle", codigo: "4265", label: "Ingreso de ejercicios anteriores", valor: (v) => v.ingrEjerciciosAnt },
  { tipo: "detalle", codigo: "4255", label: "Indemnizaciones", valor: (v) => v.ingrIndemnizaciones },
  { tipo: "detalle", codigo: "4295", label: "Diversos- Beneficio Paef", valor: (v) => v.ingrDiversos },
  { tipo: "total", label: "TOTAL INGRESOS NO OPERATIVOS", valor: (v) => v.ingresosNoOperativos },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "UTILIDAD ANTES DE IMPUESTOS", valor: (v) => v.utilidadAntesImpuestos },
  { tipo: "espacio" },
  { tipo: "detalle", codigo: "54", label: "Provisión impuesto renta", valor: (v) => v.provisionImpuestoFirplak },
  { tipo: "detalle", label: "Provisión Viventta", valor: (v) => v.provisionImpuestoViventta },
  { tipo: "total", label: "TOTAL IMPUESTOS", valor: (v) => v.provisionImpuestoRenta },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "UTILIDAD DEL PERIODO", valor: (v) => v.utilidadPeriodo },
];

const FMT_MILES = "#,##0;-#,##0;-";
const FMT_PCT = "0%;-0%;-";
const GRIS = "64748B";

export type PeriodoHoja = { mes: string; anio: number; valores: V };

export function buildHojaResultados(opts: {
  titulo: string;
  tipo: "Mensual" | "Acumulado";
  periodos: [PeriodoHoja, PeriodoHoja, PeriodoHoja];
  variacion12: string;
  variacion13: string;
}): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const [p1, p2, p3] = opts.periodos;

  const set = (r: number, c: number, v: string | number, z?: string, s?: Record<string, unknown>) => {
    ws[XLSX.utils.encode_cell({ r, c })] = { v, t: typeof v === "number" ? "n" : "s", ...(z ? { z } : {}), ...(s ? { s } : {}) };
  };
  const C = { B: 1, C: 2, F: 5, G: 6, H: 7, I: 8, J: 9, K: 10, L: 11, M: 12, N: 13, O: 14 };

  // Títulos (filas 1-3, combinadas y centradas como el archivo base)
  const centro = { horizontal: "center" };
  set(0, 0, opts.titulo, undefined, { font: { bold: true, sz: 12 }, alignment: centro });
  set(1, 0, "COMPARATIVO", undefined, { font: { bold: true }, alignment: centro });
  set(2, 0, "(Cifras en miles de pesos)", undefined, { font: { italic: true }, alignment: centro });

  // Encabezados (filas 4-5)
  const enc = { font: { bold: true }, alignment: { horizontal: "center", vertical: "center", wrapText: true } };
  const encBorde = { ...enc, border: { bottom: { style: "thin", color: { rgb: GRIS } } } };
  set(3, C.C, opts.tipo, undefined, { font: { bold: true } });
  set(3, C.F, p1.mes, undefined, enc);
  set(4, C.F, p1.anio, "0", encBorde);
  set(4, C.G, "%", undefined, encBorde);
  set(3, C.H, p2.mes, undefined, enc);
  set(4, C.H, p2.anio, "0", encBorde);
  set(4, C.I, "%", undefined, encBorde);
  set(3, C.J, opts.variacion12, undefined, enc);
  set(4, C.J, "$", undefined, encBorde);
  set(4, C.K, "%", undefined, encBorde);
  set(3, C.L, p3.mes, undefined, enc);
  set(4, C.L, p3.anio, "0", encBorde);
  set(4, C.M, "%", undefined, encBorde);
  set(3, C.N, opts.variacion13, undefined, enc);
  set(4, C.N, "$", undefined, encBorde);
  set(4, C.O, "%", undefined, encBorde);

  const ventas = [p1, p2, p3].map((p) => p.valores.totalVentasNetas);
  const miles = (x: number) => Math.round(x / 1000);
  const pct = (a: number, b: number) => (b === 0 ? null : a / b);

  let r = 5;
  for (const l of LINEAS) {
    if (l.tipo === "espacio") { r++; continue; }
    if (l.tipo === "seccion") {
      set(r, C.C, l.label, undefined, { font: { bold: true, underline: true } });
      r++;
      continue;
    }
    const negrilla = l.tipo !== "detalle";
    const fondo = l.tipo === "utilidad" ? { fill: { patternType: "solid", fgColor: { rgb: "E2E8F0" } } } : {};
    const borde =
      l.tipo === "total"
        ? { border: { top: { style: "thin", color: { rgb: GRIS } } } }
        : l.tipo === "utilidad"
          ? { border: { top: { style: "thin", color: { rgb: GRIS } }, bottom: { style: "double", color: { rgb: GRIS } } } }
          : {};
    const sTxt = { font: { bold: negrilla }, ...fondo };
    const sNum = { font: { bold: negrilla }, ...fondo, ...borde };
    const sPct = { font: { bold: negrilla, italic: true, color: { rgb: "475569" } }, ...fondo, ...borde };

    const [v1, v2, v3] = [p1, p2, p3].map((p) => l.valor(p.valores));
    if (l.codigo) set(r, C.B, l.codigo, undefined, { font: { color: { rgb: "94A3B8" }, sz: 9 }, alignment: { horizontal: "left" }, ...fondo });
    set(r, C.C, l.label, undefined, sTxt);

    const numero = (c: number, x: number) => set(r, c, miles(x), FMT_MILES, sNum);
    const porcentaje = (c: number, x: number | null) => set(r, c, x ?? 0, FMT_PCT, sPct);

    numero(C.F, v1); porcentaje(C.G, pct(v1, ventas[0]));
    numero(C.H, v2); porcentaje(C.I, pct(v2, ventas[1]));
    numero(C.J, v1 - v2); porcentaje(C.K, pct(v1 - v2, v2));
    numero(C.L, v3); porcentaje(C.M, pct(v3, ventas[2]));
    numero(C.N, v1 - v3); porcentaje(C.O, pct(v1 - v3, v3));
    r++;
  }

  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: r - 1, c: C.O } });
  ws["!merges"] = [0, 1, 2].map((i) => ({ s: { r: i, c: 0 }, e: { r: i, c: C.O } }));
  ws["!cols"] = [
    { wch: 2 }, { wch: 14 }, { wch: 38 }, { hidden: true, wch: 2 }, { hidden: true, wch: 2 },
    { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 },
  ];
  ws["!rows"] = [{}, {}, {}, { hpt: 30 }];
  return ws;
}
