import * as XLSX from "xlsx-js-style";
import { columnasCosto, filasCosto, type DatosCosto } from "@/lib/informe/costo";
import { celda, escribirEncabezado, escribirFilas } from "./hoja-informe";

// Hoja "Estado del Costo" con el formato del informe de Junta: un bloque acumulado (año actual vs
// año anterior) y debajo un bloque mensual (mes actual vs mes anterior).
// Columnas: B concepto | C valor 1 | D % | E valor 2 | F % | G variación | H %. Miles de pesos.

const COLS_DATOS = [2, 3, 4, 5, 6, 7]; // C..H

function escribirBloque(ws: XLSX.WorkSheet, fila0: number, titulo: string, d: DatosCosto): number {
  const centro = { horizontal: "center" };
  celda(ws, fila0, 1, titulo, undefined, { font: { bold: true, sz: 12 }, alignment: centro });
  celda(ws, fila0 + 1, 1, "COMPARATIVO", undefined, { font: { bold: true }, alignment: centro });
  celda(ws, fila0 + 2, 1, "Cifras en miles de pesos", undefined, { font: { italic: true }, alignment: centro });
  ws["!merges"]!.push(...[0, 1, 2].map((i) => ({ s: { r: fila0 + i, c: 1 }, e: { r: fila0 + i, c: 7 } })));

  const columnas = columnasCosto(d);
  escribirEncabezado(ws, fila0 + 4, COLS_DATOS, columnas);
  return escribirFilas(ws, fila0 + 7, { colLabel: 1, colsDatos: COLS_DATOS, columnas, filas: filasCosto(d) });
}

export function buildHojaCosto(acumulado: DatosCosto, mensual: DatosCosto): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = { "!merges": [] };
  const fin = escribirBloque(ws, 0, "ESTADO DEL COSTO DE PRODUCCION Y VENTAS", acumulado);
  const finMensual = escribirBloque(ws, fin + 3, "ESTADO DEL COSTO DE PRODUCCION Y VENTAS MENSUAL", mensual);
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: finMensual, c: 7 } });
  ws["!cols"] = [{ wch: 2 }, { wch: 46 }, { wch: 13 }, { wch: 8 }, { wch: 13 }, { wch: 8 }, { wch: 13 }, { wch: 8 }];
  return ws;
}
