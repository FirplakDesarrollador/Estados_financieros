import type { ValoresResultado } from "@/lib/data/estado-resultados-mensual";
import { fila, fraccion, type ColumnaInforme, type FilaInforme } from "./modelo";

// Estado de Resultados (mensual y acumulado) con los renglones del informe de Junta.
// Columnas: período 1 | % ventas | período 2 | % ventas | var 1-2 $ | var % |
//           período 3 | % ventas | var 1-3 $ | var %

type V = ValoresResultado;

type Linea =
  | { tipo: "seccion"; label: string }
  | { tipo: "espacio" }
  | { tipo: "detalle" | "total" | "utilidad"; codigo?: string; label: string; valor: (v: V) => number; viventta?: boolean };

const LINEAS: Linea[] = [
  { tipo: "seccion", label: "VENTAS" },
  { tipo: "detalle", codigo: "4120-4135", label: "Nacionales", valor: (v) => v.ventasNacionales },
  { tipo: "detalle", codigo: "4120-4135-4205", label: "Exportaciones", valor: (v) => v.ventasExportaciones },
  { tipo: "detalle", codigo: "4235", label: "Servicios", valor: (v) => v.ventasServicios },
  { tipo: "detalle", codigo: "4205", label: "De materia prima", valor: (v) => v.ventasMP },
  { tipo: "detalle", codigo: "4175-4275", label: "Devoluciones", valor: (v) => v.devolucionesFirplak },
  { tipo: "detalle", codigo: "5305", label: "Descuentos financieros", valor: (v) => v.descuentosFinancierosVentas },
  { tipo: "detalle", codigo: "4235", label: "Viventta", valor: (v) => v.ventasViventta + v.devolucionesViventta, viventta: true },
  { tipo: "total", label: "TOTAL VENTAS NETAS", valor: (v) => v.totalVentasNetas },
  { tipo: "espacio" },
  { tipo: "detalle", codigo: "6120-6135", label: "Costo de productos vendidos", valor: (v) => v.costoFirplak },
  { tipo: "detalle", label: "Costo Viventta", valor: (v) => v.costoViventta, viventta: true },
  { tipo: "detalle", label: "Descuentos financieros aprovechados", valor: (v) => v.descuentosFinancierosAprovechados },
  { tipo: "total", label: "TOTAL COSTO DE VENTAS", valor: (v) => v.totalCostoVentas },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "UTILIDAD BRUTA EN VENTAS", valor: (v) => v.utilidadBrutaVentas },
  { tipo: "espacio" },
  { tipo: "seccion", label: "GASTOS OPERATIVOS" },
  { tipo: "detalle", codigo: "51", label: "Administración", valor: (v) => v.gastosAdministracionFirplak },
  { tipo: "detalle", codigo: "52", label: "Ventas", valor: (v) => v.gastosVentasFirplak },
  { tipo: "detalle", codigo: "51", label: "Viventta", valor: (v) => v.gastosAdministracionViventta, viventta: true },
  { tipo: "detalle", codigo: "52", label: "Viventta", valor: (v) => v.gastosVentasViventta, viventta: true },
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
  { tipo: "detalle", label: "Provisión Viventta", valor: (v) => v.provisionImpuestoViventta, viventta: true },
  { tipo: "total", label: "TOTAL IMPUESTOS", valor: (v) => v.provisionImpuestoRenta },
  { tipo: "espacio" },
  { tipo: "utilidad", label: "UTILIDAD DEL PERIODO", valor: (v) => v.utilidadPeriodo },
];

export type PeriodoResultado = { mes: string; anio: number; valores: V };

export function columnasResultados(
  periodos: [PeriodoResultado, PeriodoResultado, PeriodoResultado],
  variacion12: string,
  variacion13: string,
): ColumnaInforme[] {
  const [p1, p2, p3] = periodos;
  return [
    { tipo: "miles", arriba: p1.mes, abajo: p1.anio },
    { tipo: "pct", abajo: "%" },
    { tipo: "miles", arriba: p2.mes, abajo: p2.anio },
    { tipo: "pct", abajo: "%" },
    { tipo: "miles", arriba: variacion12, abajo: "$" },
    { tipo: "pct", abajo: "%" },
    { tipo: "miles", arriba: p3.mes, abajo: p3.anio },
    { tipo: "pct", abajo: "%" },
    { tipo: "miles", arriba: variacion13, abajo: "$" },
    { tipo: "pct", abajo: "%" },
  ];
}

// conViventta: false oculta los renglones propios de Viventta (vista solo Firplak).
export function filasResultados(
  periodos: [PeriodoResultado, PeriodoResultado, PeriodoResultado],
  conViventta = true,
): FilaInforme[] {
  const [a, b, c] = periodos.map((p) => p.valores);
  const lineas = conViventta ? LINEAS : LINEAS.filter((l) => !("viventta" in l && l.viventta));
  return lineas.map((l) => {
    if (l.tipo === "espacio") return fila("espacio");
    if (l.tipo === "seccion") return fila("seccion", l.label);
    const [v1, v2, v3] = [a, b, c].map(l.valor);
    return fila(
      l.tipo,
      l.label,
      [
        v1, fraccion(v1, a.totalVentasNetas),
        v2, fraccion(v2, b.totalVentasNetas),
        v1 - v2, fraccion(v1 - v2, v2),
        v3, fraccion(v3, c.totalVentasNetas),
        v1 - v3, fraccion(v1 - v3, v3),
      ],
      l.codigo,
    );
  });
}
