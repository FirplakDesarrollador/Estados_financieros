import * as XLSX from "xlsx-js-style";
import type { ColumnaInforme, FilaInforme } from "@/lib/informe/modelo";

// Escribe en una hoja las filas de un estado (src/lib/informe) con el formato del informe de Junta.
// Dinero en miles de pesos; porcentajes como número sin el signo % (12,5 y no 12,5 %).

export const FMT_MILES = "#,##0;-#,##0;-";
export const FMT_PUNTOS = "0;-0;-"; // porcentaje en puntos, sin decimales ni signo %
const GRIS = "64748B";

type Estilo = Record<string, unknown>;

export function celda(ws: XLSX.WorkSheet, r: number, c: number, v: string | number, z?: string, s?: Estilo) {
  ws[XLSX.utils.encode_cell({ r, c })] = { v, t: typeof v === "number" ? "n" : "s", ...(z ? { z } : {}), ...(s ? { s } : {}) };
}

// Encabezado de dos líneas: "arriba" (mes, Variación…) y "abajo" (año, $, %), con línea inferior.
export function escribirEncabezado(ws: XLSX.WorkSheet, r: number, colsDatos: number[], columnas: ColumnaInforme[]) {
  const enc = { font: { bold: true }, alignment: { horizontal: "center", vertical: "center", wrapText: true } };
  const encB = { ...enc, border: { bottom: { style: "thin", color: { rgb: GRIS } } } };
  columnas.forEach((col, i) => {
    if (col.arriba) celda(ws, r, colsDatos[i], col.arriba, undefined, enc);
    celda(ws, r + 1, colsDatos[i], col.abajo, typeof col.abajo === "number" ? "0" : undefined, encB);
  });
}

// Devuelve la fila siguiente a la última escrita.
export function escribirFilas(
  ws: XLSX.WorkSheet,
  fila0: number,
  opts: { colCodigo?: number; colLabel: number; colsDatos: number[]; columnas: ColumnaInforme[]; filas: FilaInforme[] },
): number {
  let r = fila0;
  for (const f of opts.filas) {
    if (f.tipo === "espacio") { r++; continue; }
    if (f.tipo === "seccion") {
      celda(ws, r, opts.colLabel, f.label, undefined, { font: { bold: true } });
      r++;
      continue;
    }
    const negrilla = f.tipo !== "detalle";
    const fondo = f.tipo === "utilidad" ? { fill: { patternType: "solid", fgColor: { rgb: "E2E8F0" } } } : {};
    const borde =
      f.tipo === "total" || f.tipo === "subtotal"
        ? { border: { top: { style: "thin", color: { rgb: GRIS } } } }
        : f.tipo === "utilidad"
          ? { border: { top: { style: "thin", color: { rgb: GRIS } }, bottom: { style: "double", color: { rgb: GRIS } } } }
          : {};
    const sNum = { font: { bold: negrilla }, ...fondo, ...borde };
    const sPct = { font: { bold: negrilla, italic: true, color: { rgb: "475569" } }, ...fondo, ...borde };

    if (opts.colCodigo !== undefined && f.codigo) {
      celda(ws, r, opts.colCodigo, f.codigo, undefined, { font: { color: { rgb: "94A3B8" }, sz: 9 }, alignment: { horizontal: "left" }, ...fondo });
    }
    celda(ws, r, opts.colLabel, f.label, undefined, { font: { bold: negrilla }, ...fondo });
    opts.columnas.forEach((col, i) => {
      const v = f.celdas[i];
      const c = opts.colsDatos[i];
      if (v === null || v === undefined) {
        // Celda vacía, pero con el mismo fondo y bordes del renglón.
        if (f.tipo !== "detalle") celda(ws, r, c, "", undefined, col.tipo === "pct" ? sPct : sNum);
        return;
      }
      if (col.tipo === "pct") celda(ws, r, c, Math.round(v * 100), FMT_PUNTOS, sPct);
      else celda(ws, r, c, Math.round(v / 1000), FMT_MILES, sNum);
    });
    r++;
  }
  return r;
}
