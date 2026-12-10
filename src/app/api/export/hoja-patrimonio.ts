import * as XLSX from "xlsx-js-style";
import type { EstadoCambiosPatrimonio } from "@/lib/data/estado-cambios-patrimonio";
import { columnasPatrimonio, filasPatrimonio } from "@/lib/informe/patrimonio";
import { nombreMes } from "@/lib/format";
import { celda, escribirFilas } from "./hoja-informe";

// Hoja "Cambios en el Patrimonio" con el formato del informe de Junta.
// Columnas: A componente | B Capital social | C Superávit | D Reservas | E Resultados del ejercicio |
//           F Ejercicios anteriores | G Utilidades retenidas apertura | H Total. Miles de pesos.

const COLS_DATOS = [1, 2, 3, 4, 5, 6, 7];

export function buildHojaPatrimonio(data: EstadoCambiosPatrimonio): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const { periodo } = data;
  const dia = new Date(periodo.anio, periodo.mes, 0).getDate();
  const linea = { style: "thin", color: { rgb: "000000" } };

  const centrado = { font: { bold: true }, alignment: { horizontal: "center" } };
  celda(ws, 1, 0, "ESTADOS DE CAMBIOS EN EL PATRIMONIO", undefined, centrado);
  celda(ws, 2, 0, `AL ${dia} de ${nombreMes(periodo.mes)} ${periodo.anio}`, undefined, centrado);
  celda(ws, 3, 0, "(Cifras expresadas en miles de pesos colombianos)", undefined, { alignment: { horizontal: "center" } });

  const enc = { font: { bold: true }, alignment: { horizontal: "center", vertical: "center", wrapText: true }, border: { top: linea, bottom: linea } };
  celda(ws, 4, 0, "COMPONENTE", undefined, enc);
  columnasPatrimonio.forEach((c, i) => celda(ws, 4, COLS_DATOS[i], c.abajo, undefined, enc));

  const fin = escribirFilas(ws, 5, { colLabel: 0, colsDatos: COLS_DATOS, columnas: columnasPatrimonio, filas: filasPatrimonio(data) });

  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: fin - 1, c: 7 } });
  ws["!merges"] = [1, 2, 3].map((r) => ({ s: { r, c: 0 }, e: { r, c: 7 } }));
  ws["!cols"] = [{ wch: 31 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 17 }, { wch: 19 }, { wch: 16 }];
  ws["!rows"] = [{}, {}, {}, {}, { hpt: 45 }];
  return ws;
}
