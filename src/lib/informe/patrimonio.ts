import type { EstadoCambiosPatrimonio, ComponentePatrimonio } from "@/lib/data/estado-cambios-patrimonio";
import { nombreMes } from "@/lib/format";
import { fila, type ColumnaInforme, type FilaInforme } from "./modelo";

// Estado de Cambios en el Patrimonio con los renglones del informe de Junta.

const COMPONENTES: { key: keyof ComponentePatrimonio; label: string }[] = [
  { key: "capitalSocial", label: "Capital social" },
  { key: "superavitCapital", label: "Superávit de capital" },
  { key: "reservas", label: "Reservas" },
  { key: "resultadosEjercicio", label: "Resultados del ejercicio" },
  { key: "resultadosEjAnteriores", label: "Resultados de ejercicios anteriores" },
  { key: "utilidadesRetenidas", label: "Utilidades retenidas en balance de apertura" },
  { key: "total", label: "Total" },
];

export const columnasPatrimonio: ColumnaInforme[] = COMPONENTES.map((c) => ({ tipo: "miles", abajo: c.label }));

export function filasPatrimonio(data: EstadoCambiosPatrimonio): FilaInforme[] {
  const { periodo, filas } = data;
  const mes = nombreMes(periodo.mes);
  const dia = new Date(periodo.anio, periodo.mes, 0).getDate();
  const anioAnt = periodo.anio - 1;
  const [inicial, utilidades, dividendos, cierre] = filas.map((f) => f.valores);

  const saldo = (v: ComponentePatrimonio | undefined) => COMPONENTES.map((c) => v?.[c.key] ?? 0);
  // Movimientos: solo los componentes con valor (y siempre el total).
  const movimiento = (v: ComponentePatrimonio | undefined) =>
    COMPONENTES.map((c) => {
      const x = v?.[c.key] ?? 0;
      return c.key === "total" || Math.round(x / 1000) !== 0 ? x : null;
    });

  return [
    fila("total", `Saldo Inicial 31/12/${anioAnt}`, saldo(inicial)),
    fila("detalle", "Distribución dividendos", COMPONENTES.map(() => null)),
    fila("total", `Saldo 31/12/${anioAnt}`, saldo(inicial)),
    fila("detalle", `Utilidades ${mes} ${periodo.anio}`, movimiento(utilidades)),
    fila("detalle", "Distribución dividendos", movimiento(dividendos)),
    fila("utilidad", `Saldo NIIF ${mes} ${dia} ${periodo.anio}`, saldo(cierre)),
  ];
}
