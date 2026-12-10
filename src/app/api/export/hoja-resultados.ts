import * as XLSX from "xlsx-js-style";
import { columnasResultados, filasResultados, type PeriodoResultado } from "@/lib/informe/resultados";
import { celda, escribirEncabezado, escribirFilas } from "./hoja-informe";

// Hojas "Estado de Resultados Mensual" y "Acumulado" con el formato del informe de Junta.
//
// Columnas (D y E ocultas, igual que el archivo base):
//   B código | C concepto | F período 1 | G % ventas | H período 2 | I % ventas |
//   J variación 1 vs 2 | K % | L período 3 | M % ventas | N variación 1 vs 3 | O %
// Valores en miles de pesos.

export type PeriodoHoja = PeriodoResultado;

const COLS_DATOS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // F..O

export function buildHojaResultados(opts: {
  titulo: string;
  tipo: "Mensual" | "Acumulado";
  periodos: [PeriodoHoja, PeriodoHoja, PeriodoHoja];
  variacion12: string;
  variacion13: string;
  conViventta?: boolean;
}): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};

  // Títulos (filas 1-3, combinadas y centradas como el archivo base)
  const centro = { horizontal: "center" };
  celda(ws, 0, 0, opts.titulo, undefined, { font: { bold: true, sz: 12 }, alignment: centro });
  celda(ws, 1, 0, "COMPARATIVO", undefined, { font: { bold: true }, alignment: centro });
  celda(ws, 2, 0, "(Cifras en miles de pesos)", undefined, { font: { italic: true }, alignment: centro });

  // Encabezados (filas 4-5)
  const columnas = columnasResultados(opts.periodos, opts.variacion12, opts.variacion13);
  celda(ws, 3, 2, opts.tipo, undefined, { font: { bold: true } });
  escribirEncabezado(ws, 3, COLS_DATOS, columnas);

  const fin = escribirFilas(ws, 5, { colCodigo: 1, colLabel: 2, colsDatos: COLS_DATOS, columnas, filas: filasResultados(opts.periodos, opts.conViventta ?? true) });

  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: fin - 1, c: 14 } });
  ws["!merges"] = [0, 1, 2].map((i) => ({ s: { r: i, c: 0 }, e: { r: i, c: 14 } }));
  ws["!cols"] = [
    { wch: 2 }, { wch: 14 }, { wch: 38 }, { hidden: true, wch: 2 }, { hidden: true, wch: 2 },
    { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 }, { wch: 13 }, { wch: 7 },
  ];
  ws["!rows"] = [{}, {}, {}, { hpt: 30 }];
  return ws;
}
