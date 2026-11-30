import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx-js-style";
import { getEstadoCostoMensual, getDetalleCostoMensual } from "@/lib/data/estado-costo-mensual";
import { DEFAULT_EMPRESA } from "@/lib/companies";
import { getEstadoCostoAcumulado, getDetalleCostoAcumulado } from "@/lib/data/estado-costo-acumulado";
import { getEstadoResultadosMensual } from "@/lib/data/estado-resultados-mensual";
import { getEstadoResultadosAcumulado } from "@/lib/data/estado-resultados-acumulado";
import { getBalanceGeneral, alinearSituacionFinanciera, ultimoDiaMes, type FilaSF } from "@/lib/data/balance-general";
import { getEmpresa } from "@/lib/companies";
import { getEstadoCambiosPatrimonio } from "@/lib/data/estado-cambios-patrimonio";
import { nombreMes, formatMiles, formatPorcentaje } from "@/lib/format";
import type { Period } from "@/lib/data/estado-costo-mensual";

// ─── Helpers ────────────────────────────────────────────────────────────────

function pct(v: number | null | undefined) {
  return v === null || v === undefined ? "" : formatPorcentaje(v);
}

function varPct(actual: number, ant: number): string {
  if (ant === 0) return "";
  return formatPorcentaje((actual - ant) / ant);
}

type Row = unknown[];
const SEP: Row = [];

function titulo(text: string): Row { return [text]; }
function subtitulo(text: string): Row { return [text]; }

// ─── Estilo ──────────────────────────────────────────────────────────────────

function applyStyles(ws: XLSX.WorkSheet, boldRows: number[], grayRows: number[]) {
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  ws["!cols"] = Array.from({ length: range.e.c + 1 }, (_, i) =>
    i === 0 ? { wch: 46 } : { wch: 20 },
  );
  for (let r = range.s.r; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!ws[addr]) continue;
      const isBold = boldRows.includes(r);
      const isGray = grayRows.includes(r);
      ws[addr].s = {
        font: { bold: isBold },
        fill: isGray ? { fgColor: { rgb: "E2E8F0" } } : undefined,
      };
    }
  }
  return ws;
}

// ─── Hoja: Costo Mensual con detalle ────────────────────────────────────────

type CostoMenDetalle = Awaited<ReturnType<typeof getDetalleCostoMensual>>;

function costoMenFilas(comp: CostoMenDetalle): Row[] {
  return comp.componentes.map((c) => [
    `    ${c.label}`,
    formatMiles(c.actual),
    "",
    formatMiles(c.mesAnterior),
    "",
    formatMiles(c.variacion),
    pct(c.variacion !== 0 && c.mesAnterior !== 0 ? c.variacion / c.mesAnterior : null),
  ]);
}

function buildCostoMensual(
  data: Awaited<ReturnType<typeof getEstadoCostoMensual>>,
  detalles: Record<string, CostoMenDetalle>,
): { rows: Row[]; boldRows: number[]; grayRows: number[] } {
  const { periodoActual, periodoAnterior } = data;
  const colA = `${nombreMes(periodoActual.mes)} ${periodoActual.anio}`;
  const colB = `${nombreMes(periodoAnterior.mes)} ${periodoAnterior.anio}`;

  const rows: Row[] = [];
  const boldRows: number[] = [];
  const grayRows: number[] = [];

  const push = (...r: Row[]) => rows.push(...r);
  const bold = () => boldRows.push(rows.length - 1);
  const gray = () => grayRows.push(rows.length - 1);

  push(titulo("ESTADO DEL COSTO DE PRODUCCIÓN Y VENTAS MENSUAL"));
  push(subtitulo(`${colA} vs ${colB}`));
  push(SEP);
  push(["Concepto", colA, "% Vtas", colB, "% Vtas Ant.", "Variación", "% Variación"]); bold(); gray();
  push(SEP);

  // ── Costo MP Utilizada ──
  const mp = detalles["costo-mp-utilizada"];
  push([`COSTO MP UTILIZADA`, formatMiles(mp.totalActual), "", formatMiles(mp.totalAnterior), "", formatMiles(mp.totalActual - mp.totalAnterior), varPct(mp.totalActual, mp.totalAnterior)]); bold();
  push(...costoMenFilas(mp));
  push(SEP);

  // ── MOD ──
  const mod = detalles["costo-mod"];
  push([`COSTO M.O.D.`, formatMiles(mod.totalActual), "", formatMiles(mod.totalAnterior), "", formatMiles(mod.totalActual - mod.totalAnterior), varPct(mod.totalActual, mod.totalAnterior)]); bold();
  push(...costoMenFilas(mod));
  push(SEP);

  // ── CIF ──
  const cif = detalles["cif"];
  push([`CIF (COSTOS INDIRECTOS DE FABRICACIÓN)`, formatMiles(cif.totalActual), "", formatMiles(cif.totalAnterior), "", formatMiles(cif.totalActual - cif.totalAnterior), varPct(cif.totalActual, cif.totalAnterior)]); bold();
  push(...costoMenFilas(cif));
  push(SEP);

  // ── Totales del encadenamiento ──
  for (const f of data.filas) {
    push([
      f.label.toUpperCase(),
      formatMiles(f.actual),
      pct(f.porcentaje),
      formatMiles(f.mesAnterior),
      pct(f.porcentajeMesAnterior),
      formatMiles(f.variacion),
      pct(f.porcentajeVariacion),
    ]); bold(); if (f.destacado) gray();
  }

  return { rows, boldRows, grayRows };
}

// ─── Hoja: Costo Acumulado con detalle ──────────────────────────────────────

type CostoAcumDetalle = Awaited<ReturnType<typeof getDetalleCostoAcumulado>>;

function costoAcumFilas(comp: CostoAcumDetalle): Row[] {
  return comp.componentes.map((c) => [
    `    ${c.label}`,
    formatMiles(c.actual),
    "",
    formatMiles(c.anioAnterior),
    "",
    formatMiles(c.variacion),
    pct(c.variacion !== 0 && c.anioAnterior !== 0 ? c.variacion / c.anioAnterior : null),
  ]);
}

function buildCostoAcumulado(
  data: Awaited<ReturnType<typeof getEstadoCostoAcumulado>>,
  detalles: Record<string, CostoAcumDetalle>,
): { rows: Row[]; boldRows: number[]; grayRows: number[] } {
  const { periodoActual, periodoAnterior } = data;
  const colA = `Acum. ${periodoActual.anio}`;
  const colB = `Acum. ${periodoAnterior.anio}`;

  const rows: Row[] = [];
  const boldRows: number[] = [];
  const grayRows: number[] = [];

  const push = (...r: Row[]) => rows.push(...r);
  const bold = () => boldRows.push(rows.length - 1);
  const gray = () => grayRows.push(rows.length - 1);

  push(titulo("ESTADO DEL COSTO DE PRODUCCIÓN Y VENTAS ACUMULADO"));
  push(subtitulo(`Acumulado a ${periodoActual.mes}/${periodoActual.anio} vs ${periodoAnterior.mes}/${periodoAnterior.anio}`));
  push(SEP);
  push(["Concepto", colA, "% Vtas", colB, "% Vtas Ant.", "Variación", "% Variación"]); bold(); gray();
  push(SEP);

  const mp = detalles["costo-mp-utilizada"];
  push([`COSTO MP UTILIZADA`, formatMiles(mp.totalActual), "", formatMiles(mp.totalAnterior), "", formatMiles(mp.totalActual - mp.totalAnterior), varPct(mp.totalActual, mp.totalAnterior)]); bold();
  push(...costoAcumFilas(mp));
  push(SEP);

  const mod = detalles["costo-mod"];
  push([`COSTO M.O.D.`, formatMiles(mod.totalActual), "", formatMiles(mod.totalAnterior), "", formatMiles(mod.totalActual - mod.totalAnterior), varPct(mod.totalActual, mod.totalAnterior)]); bold();
  push(...costoAcumFilas(mod));
  push(SEP);

  const cif = detalles["cif"];
  push([`CIF (COSTOS INDIRECTOS DE FABRICACIÓN)`, formatMiles(cif.totalActual), "", formatMiles(cif.totalAnterior), "", formatMiles(cif.totalActual - cif.totalAnterior), varPct(cif.totalActual, cif.totalAnterior)]); bold();
  push(...costoAcumFilas(cif));
  push(SEP);

  for (const f of data.filas) {
    push([
      f.label.toUpperCase(),
      formatMiles(f.actual),
      pct(f.porcentaje),
      formatMiles(f.anioAnterior),
      pct(f.porcentajeAnioAnterior),
      formatMiles(f.variacion),
      pct(f.porcentajeVariacion),
    ]); bold(); if (f.destacado) gray();
  }

  return { rows, boldRows, grayRows };
}

// ─── Hoja: Resultados (Mensual & Acumulado) con detalle ─────────────────────

type FilaR = { label: string; actual: number; mesAnterior: number; destacado?: boolean };

function buildResultados(
  filas: FilaR[],
  detalles: {
    ventasNetas: FilaR[];
    costoVentas: FilaR[];
    gastosOperativos: FilaR[];
    ingresosNoOperativos: FilaR[];
    gastosNoOperativos: FilaR[];
  },
  tituloStr: string,
  subtituloStr: string,
  colA: string,
  colB: string,
): { rows: Row[]; boldRows: number[]; grayRows: number[] } {
  const rows: Row[] = [];
  const boldRows: number[] = [];
  const grayRows: number[] = [];

  const push = (...r: Row[]) => rows.push(...r);
  const bold = () => boldRows.push(rows.length - 1);
  const gray = () => grayRows.push(rows.length - 1);

  const detRow = (f: FilaR, indent = "    "): Row => [
    `${indent}${f.label}`,
    formatMiles(f.actual),
    formatMiles(f.mesAnterior),
    formatMiles(f.actual - f.mesAnterior),
    varPct(f.actual, f.mesAnterior),
  ];

  push(titulo(tituloStr));
  push(subtitulo(subtituloStr));
  push(SEP);
  push(["Concepto", colA, colB, "Variación", "% Variación"]); bold(); gray();
  push(SEP);

  // Map label → detail section
  const detailMap: Record<string, FilaR[]> = {
    "Ventas Netas": detalles.ventasNetas,
    "Costo de Ventas": detalles.costoVentas,
    "Gastos Operativos": detalles.gastosOperativos,
    "Ingresos No Operativos": detalles.ingresosNoOperativos,
    "Gastos No Operativos": detalles.gastosNoOperativos,
  };

  for (const f of filas) {
    push(detRow(f, "")); bold(); if (f.destacado) gray();
    const sub = detailMap[f.label];
    if (sub?.length) {
      push(...sub.map((s) => detRow(s)));
      push(SEP);
    }
  }

  return { rows, boldRows, grayRows };
}

// ─── Hoja: Estado de Situación Financiera (igual a la app, lado a lado) ─────
//
// Columnas: A código | B cuenta | C año actual | D año anterior | E var $ | F var %
//           G (separador)
//           H código | I cuenta | J año actual | K año anterior | L var $ | M var %
// Valores numéricos en miles de pesos (formato con negativos en rojo).
// Los estilos (.s: negrilla, rellenos, bordes) los escribe xlsx-js-style.

const FMT_MILES = "#,##0;[Red]-#,##0;0";
const FMT_PCT = "0.00%;[Red]-0.00%";

type Estilo = Record<string, unknown>;

function buildSituacionFinanciera(
  data: Awaited<ReturnType<typeof getBalanceGeneral>>,
  nombreEmpresa: string,
): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const [izq, der] = alinearSituacionFinanciera(data.detalleActivos, data.detallePasivosPatrimonio);
  const mes = nombreMes(data.periodoActual.mes);
  const dia = ultimoDiaMes(data.periodoActual);

  const borde = (estilo: "thin" | "double") => ({ bottom: { style: estilo, color: { rgb: "64748B" } } });
  const set = (r: number, c: number, v: string | number, z?: string, s?: Estilo) => {
    ws[XLSX.utils.encode_cell({ r, c })] = { v, t: typeof v === "number" ? "n" : "s", ...(z ? { z } : {}), ...(s ? { s } : {}) };
  };

  // Encabezado del documento
  set(0, 0, nombreEmpresa.toUpperCase(), undefined, { font: { bold: true, sz: 13 } });
  set(1, 0, "ESTADO DE SITUACIÓN FINANCIERA", undefined, { font: { bold: true, sz: 12 } });
  set(2, 0, "Cifras en miles de pesos", undefined, { font: { italic: true, color: { rgb: "94A3B8" } } });

  // Encabezado de columnas (filas 4 y 5)
  const H1 = 4, H2 = 5;
  const enc: Estilo = { font: { bold: true }, alignment: { horizontal: "right" } };
  for (const base of [0, 7]) {
    set(H2, base + 1, `Al ${dia} de ${mes}`, undefined, { font: { bold: true } });
    set(H1, base + 2, mes.toUpperCase(), undefined, enc);
    set(H2, base + 2, data.periodoActual.anio, "0", { ...enc, border: borde("thin") });
    set(H1, base + 3, mes.toUpperCase(), undefined, enc);
    set(H2, base + 3, data.periodoAnterior.anio, "0", { ...enc, border: borde("thin") });
    set(H1, base + 4, "Variación", undefined, enc);
    set(H2, base + 4, "$", undefined, { ...enc, border: borde("thin") });
    set(H1, base + 5, "Variación", undefined, enc);
    set(H2, base + 5, "%", undefined, { ...enc, border: borde("thin") });
  }

  const escribir = (f: FilaSF, r: number, base: number) => {
    if (f.tipo === "espacio") return;
    if (f.tipo === "seccion") {
      const principal = f.label === "ACTIVO" || f.label === "PASIVO" || f.label === "PATRIMONIO";
      set(r, base + 1, f.label, undefined, { font: { bold: true, underline: principal } });
      return;
    }
    const negrilla = f.tipo !== "detalle";
    const fondo = f.tipo === "granTotal" ? { fgColor: { rgb: "E2E8F0" } } : f.tipo === "total" ? { fgColor: { rgb: "F1F5F9" } } : undefined;
    const linea = f.tipo === "granTotal" ? borde("double") : f.tipo === "grupo" || f.tipo === "total" ? borde("thin") : undefined;
    const sTexto: Estilo = { font: { bold: negrilla }, ...(fondo ? { fill: fondo } : {}), ...(f.tipo === "detalle" ? { alignment: { indent: 1 } } : {}) };
    const sNum: Estilo = { font: { bold: negrilla }, ...(fondo ? { fill: fondo } : {}), ...(linea ? { border: linea } : {}) };

    if (f.codigo) set(r, base, f.codigo, undefined, { font: { color: { rgb: "94A3B8" }, sz: 9 }, ...(fondo ? { fill: fondo } : {}) });
    set(r, base + 1, f.label, undefined, sTexto);
    set(r, base + 2, Math.round(f.actual / 1000), FMT_MILES, sNum);
    set(r, base + 3, Math.round(f.anterior / 1000), FMT_MILES, sNum);
    set(r, base + 4, Math.round(f.variacion / 1000), FMT_MILES, sNum);
    if (f.porcentajeVariacion !== null) set(r, base + 5, f.porcentajeVariacion, FMT_PCT, sNum);
  };

  const INICIO = 7;
  izq.forEach((f, i) => {
    escribir(f, INICIO + i, 0);
    escribir(der[i], INICIO + i, 7);
  });

  const ultima = INICIO + izq.length - 1;
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: ultima, c: 12 } });
  ws["!cols"] = [
    { wch: 9 }, { wch: 44 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 10 },
    { wch: 3 },
    { wch: 9 }, { wch: 40 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 10 },
  ];
  return ws;
}

// ─── Hoja: Cambios en el Patrimonio ─────────────────────────────────────────

function buildPatrimonio(
  data: Awaited<ReturnType<typeof getEstadoCambiosPatrimonio>>,
): { rows: Row[]; boldRows: number[]; grayRows: number[] } {
  const { periodo, filas } = data;

  const rows: Row[] = [];
  const boldRows: number[] = [];
  const grayRows: number[] = [];

  const push = (...r: Row[]) => rows.push(...r);
  const bold = () => boldRows.push(rows.length - 1);
  const gray = () => grayRows.push(rows.length - 1);

  push(titulo("ESTADO DE CAMBIOS EN EL PATRIMONIO"));
  push(subtitulo(`Al ${nombreMes(periodo.mes)} ${periodo.anio} — Cifras en miles de pesos`));
  push(SEP);
  push(["Concepto", "Capital Social", "Superávit Capital", "Reservas", "Resultados Ejercicio", "Ej. Anteriores", "Ut. Retenidas", "Total"]); bold(); gray();
  push(SEP);

  for (const f of filas) {
    push([
      f.label,
      formatMiles(f.valores.capitalSocial),
      formatMiles(f.valores.superavitCapital),
      formatMiles(f.valores.reservas),
      formatMiles(f.valores.resultadosEjercicio),
      formatMiles(f.valores.resultadosEjAnteriores),
      formatMiles(f.valores.utilidadesRetenidas),
      formatMiles(f.valores.total),
    ]); if (f.destacado) { bold(); gray(); }
  }

  return { rows, boldRows, grayRows };
}

// ─── Crear WorkSheet desde rows + estilos ────────────────────────────────────

function makeSheet(build: { rows: Row[]; boldRows: number[]; grayRows: number[] }): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(build.rows);
  return applyStyles(ws, build.boldRows, build.grayRows);
}

// ─── Handler GET ────────────────────────────────────────────────────────────

const RUBROS_MENSUAL = ["costo-mp-utilizada", "costo-mod", "cif"] as const;
const RUBROS_ACUMUL = ["costo-mp-utilizada", "costo-mod", "cif"] as const;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const anio = Number(searchParams.get("anio") ?? new Date().getFullYear());
  const mes = Number(searchParams.get("mes") ?? new Date().getMonth() + 1);
  const empresa = searchParams.get("empresa") ?? DEFAULT_EMPRESA;
  const cur: Period = { anio, mes };

  // Fetch all data in parallel (detail calls are cache hits after main calls resolve)
  const [costoMen, costoAcum, resultMen, resultAcum, balance, patrimonio] = await Promise.all([
    getEstadoCostoMensual(cur, empresa),
    getEstadoCostoAcumulado(cur, empresa),
    getEstadoResultadosMensual(cur, empresa),
    getEstadoResultadosAcumulado(cur, empresa),
    getBalanceGeneral(cur, empresa),
    getEstadoCambiosPatrimonio(cur, empresa),
  ]);

  // Fetch detail rubros (cache hits — same SQL already ran above)
  const [detMenArr, detAcumArr] = await Promise.all([
    Promise.all(RUBROS_MENSUAL.map((r) => getDetalleCostoMensual(cur, r, empresa))),
    Promise.all(RUBROS_ACUMUL.map((r) => getDetalleCostoAcumulado(cur, r, empresa))),
  ]);

  const detMen = Object.fromEntries(RUBROS_MENSUAL.map((r, i) => [r, detMenArr[i]]));
  const detAcum = Object.fromEntries(RUBROS_ACUMUL.map((r, i) => [r, detAcumArr[i]]));

  // Build resultados columns
  const colAMen = `${nombreMes(resultMen.periodoActual.mes)} ${resultMen.periodoActual.anio}`;
  const colBMen = `${nombreMes(resultMen.periodoAnterior.mes)} ${resultMen.periodoAnterior.anio}`;
  const colAAcum = `Acum. ${resultAcum.periodoActual.anio}`;
  const colBAcum = `Acum. ${resultAcum.periodoAnterior.anio}`;

  const wb = XLSX.utils.book_new();

  // Mismo orden que el menú de la app.
  XLSX.utils.book_append_sheet(wb, buildSituacionFinanciera(balance, getEmpresa(empresa).nombre), "Situación Financiera");
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(buildResultados(
      resultMen.filas,
      resultMen.detalles,
      "ESTADO DE RESULTADO INTEGRAL MENSUAL",
      `${colAMen} vs ${colBMen}`,
      colAMen, colBMen,
    )),
    "Result. Mensual",
  );
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(buildResultados(
      resultAcum.filas,
      resultAcum.detalles,
      "ESTADO DE RESULTADO INTEGRAL ACUMULADO",
      `Acumulado a ${resultAcum.periodoActual.mes}/${resultAcum.periodoActual.anio} vs ${resultAcum.periodoAnterior.mes}/${resultAcum.periodoAnterior.anio}`,
      colAAcum, colBAcum,
    )),
    "Result. Acumulado",
  );
  XLSX.utils.book_append_sheet(wb, makeSheet(buildCostoMensual(costoMen, detMen)), "Costo Mensual");
  XLSX.utils.book_append_sheet(wb, makeSheet(buildCostoAcumulado(costoAcum, detAcum)), "Costo Acumulado");
  XLSX.utils.book_append_sheet(wb, makeSheet(buildPatrimonio(patrimonio)), "Cambios Patrimonio");

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Estados_Financieros_${nombreMes(mes)}_${anio}.xlsx"`,
    },
  });
}
