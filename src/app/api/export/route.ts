import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx-js-style";
import { getDetalleCostoMensual } from "@/lib/data/estado-costo-mensual";
import { DEFAULT_EMPRESA } from "@/lib/companies";
import { getDetalleCostoAcumulado } from "@/lib/data/estado-costo-acumulado";
import { getEstadoResultadosMensual } from "@/lib/data/estado-resultados-mensual";
import { getEstadoResultadosAcumulado } from "@/lib/data/estado-resultados-acumulado";
import { getBalanceGeneral, alinearSituacionFinanciera, ultimoDiaMes, type FilaSF } from "@/lib/data/balance-general";
import { getEmpresa, isConsolidado } from "@/lib/companies";
import { buildHojaResultados } from "./hoja-resultados";
import { buildHojaCosto } from "./hoja-costo";
import { buildHojaPatrimonio } from "./hoja-patrimonio";
import { getEstadoCambiosPatrimonio } from "@/lib/data/estado-cambios-patrimonio";
import { nombreMes } from "@/lib/format";
import type { Period } from "@/lib/data/estado-costo-mensual";

// El informe junta muchas consultas a la Reporting API (~15 s): más tiempo que el límite por defecto.
export const maxDuration = 60;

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
      set(r, base + 1, f.label, undefined, { font: { bold: true } });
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

// ─── Handler GET ────────────────────────────────────────────────────────────

const RUBROS_COSTO = [
  "costo-mp-utilizada", "costo-mod", "cif", "costo-prod-periodo", "costo-prod-proceso",
  "costo-prod-terminado", "costo-prod-disp-venta", "costo-venta-manufacturados",
] as const;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const anio = Number(searchParams.get("anio") ?? new Date().getFullYear());
  const mes = Number(searchParams.get("mes") ?? new Date().getMonth() + 1);
  const empresa = searchParams.get("empresa") ?? DEFAULT_EMPRESA;
  const cur: Period = { anio, mes };

  // Fetch all data in parallel (detail calls are cache hits after main calls resolve)
  const anioAnt: Period = { anio: anio - 1, mes };
  const [resultMen, resultAcum, resultMenAnioAnt, resultAcumAnioAnt, balance, patrimonio] = await Promise.all([
    getEstadoResultadosMensual(cur, empresa),
    getEstadoResultadosAcumulado(cur, empresa),
    // Informe de Junta: mismo mes del año anterior (P3) y acumulado de hace 2 años (P4)
    getEstadoResultadosMensual(anioAnt, empresa),
    getEstadoResultadosAcumulado(anioAnt, empresa),
    getBalanceGeneral(cur, empresa),
    getEstadoCambiosPatrimonio(cur, empresa),
  ]);

  // Estado del costo (P5). En el consolidado la cadena de producción es la de Firplak
  // (Viventta no fabrica). Igual que el informe de Junta, el TOTAL COSTO DE VENTA de
  // la P5 es solo el costo manufacturado: el costo de Viventta se muestra en P3/P4.
  const consolidado = isConsolidado(empresa);
  const empresaCadena = consolidado ? DEFAULT_EMPRESA : empresa;
  const [detMenArr, detAcumArr] = await Promise.all([
    Promise.all(RUBROS_COSTO.map((r) => getDetalleCostoMensual(cur, r, empresaCadena))),
    Promise.all(RUBROS_COSTO.map((r) => getDetalleCostoAcumulado(cur, r, empresaCadena))),
  ]);
  const rubrosMen = Object.fromEntries(
    RUBROS_COSTO.map((r, i) => [r, detMenArr[i].componentes.map((c) => ({ label: c.label, a: c.actual, b: c.mesAnterior }))]),
  );
  const rubrosAcum = Object.fromEntries(
    RUBROS_COSTO.map((r, i) => [r, detAcumArr[i].componentes.map((c) => ({ label: c.label, a: c.actual, b: c.anioAnterior }))]),
  );
  const par = <T extends { costoViventta: number; totalVentasNetas: number }>(v: { actual: T; anterior: T }, k: keyof T) =>
    [v.actual[k] as number, v.anterior[k] as number] as [number, number];
  const sinViventta: [number, number] = [0, 0];

  const wb = XLSX.utils.book_new();

  // Mismo orden que el menú de la app.
  XLSX.utils.book_append_sheet(wb, buildSituacionFinanciera(balance, getEmpresa(empresa).nombre), "Situación Financiera");

  const abr = (p: Period) => `${nombreMes(p.mes).slice(0, 3).toUpperCase()} ${p.anio}`;
  const pm = resultMen.periodoAnterior;
  XLSX.utils.book_append_sheet(
    wb,
    buildHojaResultados({
      titulo: "ESTADO DE RESULTADOS MENSUAL",
      tipo: "Mensual",
      periodos: [
        { mes: nombreMes(mes), anio, valores: resultMen.valores.actual },
        { mes: nombreMes(pm.mes), anio: pm.anio, valores: resultMen.valores.anterior },
        { mes: nombreMes(mes), anio: anio - 1, valores: resultMenAnioAnt.valores.actual },
      ],
      variacion12: `Variación ${abr(cur)} - ${abr(pm)}`,
      variacion13: `Variación ${abr(cur)} - ${abr(anioAnt)}`,
    }),
    "Estado de Resultados Mensual",
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildHojaResultados({
      titulo: "ESTADO DEL RESULTADO INTEGRAL",
      tipo: "Acumulado",
      periodos: [
        { mes: nombreMes(mes), anio, valores: resultAcum.valores.actual },
        { mes: nombreMes(mes), anio: anio - 1, valores: resultAcum.valores.anterior },
        { mes: nombreMes(mes), anio: anio - 2, valores: resultAcumAnioAnt.valores.anterior },
      ],
      variacion12: `VARIACIÓN ${anio}-${anio - 1}`,
      variacion13: `VARIACIÓN ${anio}-${anio - 2}`,
    }),
    "Estado de Resultados Acumulado",
  );
  const pmCosto = detMenArr[0].periodoAnterior;
  XLSX.utils.book_append_sheet(
    wb,
    buildHojaCosto(
      {
        titulo: `A ${nombreMes(mes)} ${anio}`,
        colA: anio,
        colB: anio - 1,
        rubros: rubrosAcum,
        costoViventta: sinViventta,
        ventas: par(resultAcum.valores, "totalVentasNetas"),
      },
      {
        titulo: "",
        colA: nombreMes(mes),
        colB: nombreMes(pmCosto.mes),
        anioFila: [anio, pmCosto.anio],
        rubros: rubrosMen,
        costoViventta: sinViventta,
        ventas: par(resultMen.valores, "totalVentasNetas"),
      },
    ),
    "Estado del Costo",
  );
  XLSX.utils.book_append_sheet(wb, buildHojaPatrimonio(patrimonio), "Cambios en el Patrimonio");

  const nombreEmpresaArchivo = consolidado ? "Consolidado" : getEmpresa(empresa).nombreCorto;
  const nombreArchivo = `Estados_Financieros_${nombreEmpresaArchivo}_${nombreMes(mes)}_${anio}.xlsx`;

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  });
}
