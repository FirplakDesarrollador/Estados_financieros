import * as XLSX from "xlsx-js-style";
import type { EstadoCambiosPatrimonio, ComponentePatrimonio } from "@/lib/data/estado-cambios-patrimonio";
import { nombreMes } from "@/lib/format";

// Hoja P7 Estado de cambios en el patrimonio, con el formato del informe de Junta.
// Columnas: A componente | B Capital social | C Superávit de capital | D Reservas |
//           E Resultados del ejercicio | F Resultados de ejercicios anteriores |
//           G Utilidades retenidas en balance de apertura | H Total
// Cifras en miles de pesos con formato contable.

const FMT = '_-"$"* #,##0_-;\\-"$"* #,##0_-;_-"$"* "-"??_-;_-@_-';
const COLUMNAS: (keyof ComponentePatrimonio)[] = [
  "capitalSocial", "superavitCapital", "reservas", "resultadosEjercicio",
  "resultadosEjAnteriores", "utilidadesRetenidas", "total",
];
const ENCABEZADOS = [
  "COMPONENTE", "Capital social", "Superavit de capital", "Reservas", "Resultados del ejercicio",
  "Resultados de ejercicios anteriores", "Utilidades retenidas en balance de apertura", "Total",
];

type Estilo = Record<string, unknown>;
const CERO: ComponentePatrimonio = {
  capitalSocial: 0, superavitCapital: 0, reservas: 0, resultadosEjercicio: 0,
  resultadosEjAnteriores: 0, utilidadesRetenidas: 0, total: 0,
};

export function buildHojaPatrimonio(data: EstadoCambiosPatrimonio): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const { periodo, filas } = data;
  const mes = nombreMes(periodo.mes);
  const dia = new Date(periodo.anio, periodo.mes, 0).getDate();
  const anioAnt = periodo.anio - 1;

  const linea = { style: "thin", color: { rgb: "000000" } };
  const set = (r: number, c: number, v: string | number, s?: Estilo, z?: string) => {
    ws[XLSX.utils.encode_cell({ r, c })] = { v, t: typeof v === "number" ? "n" : "s", ...(z ? { z } : {}), ...(s ? { s } : {}) };
  };

  const centrado: Estilo = { font: { bold: true }, alignment: { horizontal: "center" } };
  set(1, 0, "ESTADOS DE CAMBIOS EN EL PATRIMONIO", centrado);
  set(2, 0, `AL ${dia} de ${mes} ${periodo.anio}`, centrado);
  set(3, 0, "(Cifras expresadas en miles de pesos colombianos)", { alignment: { horizontal: "center" } });

  ENCABEZADOS.forEach((t, c) =>
    set(4, c, t, {
      font: { bold: true },
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: { top: linea, bottom: linea },
    }),
  );

  const [inicial, utilidades, dividendos, cierre] = filas.map((f) => f.valores);
  const lineas: { label: string; v: ComponentePatrimonio | null; saldo?: boolean }[] = [
    { label: `Saldo Inicial 31/12/${anioAnt}`, v: inicial, saldo: true },
    { label: "Distribucion dividendos", v: null },
    { label: `Saldo 31/12/${anioAnt}`, v: inicial, saldo: true },
    { label: `Utilidades ${mes} ${periodo.anio}`, v: utilidades ?? CERO },
    { label: "Distribucion dividendos", v: dividendos ?? CERO },
    { label: `Saldo NIIF ${mes} ${dia} ${periodo.anio}`, v: cierre, saldo: true },
  ];

  lineas.forEach((l, i) => {
    const r = 5 + i;
    const s: Estilo = l.saldo ? { font: { bold: true }, border: { top: linea, bottom: linea } } : {};
    set(r, 0, l.label, s);
    COLUMNAS.forEach((k, j) => {
      const valor = l.v ? Math.round(l.v[k] / 1000) : null;
      // Filas de movimiento: solo se muestran los componentes con valor (y el total).
      if (valor === null || (!l.saldo && valor === 0 && k !== "total")) {
        if (l.saldo) set(r, j + 1, "", s);
        return;
      }
      set(r, j + 1, valor, s, FMT);
    });
  });

  const ultima = 5 + lineas.length - 1;
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: ultima, c: 7 } });
  ws["!merges"] = [1, 2, 3].map((r) => ({ s: { r, c: 0 }, e: { r, c: 7 } }));
  ws["!cols"] = [{ wch: 31 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 17 }, { wch: 19 }, { wch: 16 }];
  ws["!rows"] = [{}, {}, {}, {}, { hpt: 45 }];
  return ws;
}
