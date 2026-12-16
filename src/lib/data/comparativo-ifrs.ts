import { getBalanceArea, getBalanceMes, type EmpresaApi } from "@/lib/reporting-api";
import type { Period } from "./fuente";
import { nombreMes } from "@/lib/format";
import {
  contraNaturaleza,
  naturalezaDe,
  saldoARevisar,
  tieneSaldoInicialIndebido,
  UMBRAL_ALERTA,
  type Naturaleza,
} from "./naturaleza";

export type { Naturaleza };

// Comparativo Local vs IFRS por cuenta según el área de valoración de SAP, del 1 de enero al último día
// del mes elegido, en árbol clase → grupo → cuenta → subcuenta → auxiliar. Cuentas de balance: saldo al
// cierre. Cuentas de resultado: movimiento del año (ver saldoARevisar en naturaleza.ts).

// Por qué se marca un auxiliar. "local"/"ifrs": el saldo de ese libro va contra la naturaleza de la
// cuenta. "signo": local e IFRS tienen saldo con signos opuestos. "inicialLocal"/"inicialIfrs": cuenta de
// resultado que arrancó el año con saldo en ese libro.
export type Alerta = "local" | "ifrs" | "signo" | "inicialLocal" | "inicialIfrs";

export type NodoComparativo = {
  codigo: string;
  nombre: string;
  nivel: 1 | 2 | 3 | 4 | 5; // clase, grupo, cuenta, subcuenta, auxiliar
  padre: string | null;
  local: number;
  ifrs: number;
  // Saldo al 1 de enero; en cuentas de resultado debería ser 0.
  inicialLocal: number;
  inicialIfrs: number;
  naturaleza: Naturaleza | null; // solo auxiliares; null = sin naturaleza fija (resultados, cierre)
  alertas: Alerta[]; // solo auxiliares
  auxiliaresConAlerta: number; // en grupos: cuántos auxiliares de abajo tienen alerta
  auxiliaresConDiferencia: number;
  tieneHijos: boolean;
};

export type ComparativoIfrs = {
  desde: string;
  hasta: string;
  nodos: NodoComparativo[]; // en orden de árbol (cada padre antes de sus hijos)
  // Saldo inicial que traen las cuentas de resultado (4 a 7): lo que quedó sin cerrar del año anterior.
  inicialResultados: { local: number; ifrs: number };
  cargadoEn: string | null;
};

const NOMBRE_CLASE: Record<string, string> = {
  "1": "ACTIVO",
  "2": "PASIVO",
  "3": "PATRIMONIO",
  "4": "INGRESOS",
  "5": "GASTOS",
  "6": "COSTOS DE VENTAS",
  "7": "COSTOS DE PRODUCCIÓN",
  "8": "CUENTAS DE ORDEN DEUDORAS",
  "9": "CUENTAS DE ORDEN ACREEDORAS",
};

export function alertasDe(
  cuenta: string,
  local: number,
  ifrs: number,
  inicialLocal: number,
  inicialIfrs: number,
  nat: Naturaleza | null,
): Alerta[] {
  const out: Alerta[] = [];
  if (tieneSaldoInicialIndebido(cuenta, inicialLocal)) out.push("inicialLocal");
  if (tieneSaldoInicialIndebido(cuenta, inicialIfrs)) out.push("inicialIfrs");
  if (contraNaturaleza(local, nat)) out.push("local");
  if (contraNaturaleza(ifrs, nat)) out.push("ifrs");
  if (Math.abs(local) >= UMBRAL_ALERTA && Math.abs(ifrs) >= UMBRAL_ALERTA && Math.sign(local) !== Math.sign(ifrs)) out.push("signo");
  return out;
}

// Código de cada nivel del árbol para un auxiliar (8 o más dígitos).
function cadena(cuenta: string): string[] {
  return [cuenta.slice(0, 1), cuenta.slice(0, 2), cuenta.slice(0, 4), cuenta.slice(0, 6), cuenta];
}

export function finDeMes({ anio, mes }: Period) {
  const dia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// Rango de fechas que se consulta, para mostrarlo: "1 de enero al 30 de noviembre de 2026".
export function textoCorte(periodo: Period) {
  const dia = Number(finDeMes(periodo).slice(8));
  return `1 de enero al ${dia} de ${nombreMes(periodo.mes).toLowerCase()} de ${periodo.anio}`;
}

export async function getComparativoIfrs(periodo: Period, empresa: EmpresaApi): Promise<ComparativoIfrs> {
  const desde = `${periodo.anio}-01-01`;
  const hasta = finDeMes(periodo);
  const [local, ifrs, balance] = await Promise.all([
    getBalanceArea("local", desde, hasta, empresa),
    getBalanceArea("ifrs", desde, hasta, empresa),
    // Solo para los nombres de grupo, cuenta y subcuenta (la API por área trae solo auxiliares; los nombres
    // de clase de SAP no corresponden al PUC, por eso se usan los de NOMBRE_CLASE).
    getBalanceMes(periodo.anio, periodo.mes, empresa).catch(() => null),
  ]);

  const nombres = new Map<string, string>();
  for (const r of balance?.rows ?? []) {
    if (r.level > 1) nombres.set(String(r.code), r.name);
  }

  // Auxiliares: unión de las cuentas de los dos libros.
  type Aux = { nombre: string; local: number; ifrs: number; inicialLocal: number; inicialIfrs: number };
  const aux = new Map<string, Aux>();
  for (const r of local.rows) {
    aux.set(r.account, { nombre: r.name, local: saldoARevisar(r.account, r), ifrs: 0, inicialLocal: r.openingBalance, inicialIfrs: 0 });
  }
  for (const r of ifrs.rows) {
    const a = aux.get(r.account) ?? { nombre: r.name, local: 0, ifrs: 0, inicialLocal: 0, inicialIfrs: 0 };
    a.ifrs = saldoARevisar(r.account, r);
    a.inicialIfrs = r.openingBalance;
    aux.set(r.account, a);
  }

  const nodos = new Map<string, NodoComparativo>();
  for (const [cuenta, a] of aux) {
    const nat = naturalezaDe(cuenta, a.nombre);
    const alertas = alertasDe(cuenta, a.local, a.ifrs, a.inicialLocal, a.inicialIfrs, nat);
    // Movió en el año pero quedó en cero en los dos libros, sin nada que alertar.
    if (Math.abs(a.local) < 0.5 && Math.abs(a.ifrs) < 0.5 && alertas.length === 0) continue;
    const niveles = cadena(cuenta);
    const conDif = Math.abs(a.local - a.ifrs) >= 1;
    niveles.forEach((codigo, i) => {
      const esAux = i === niveles.length - 1;
      let n = nodos.get(codigo);
      if (!n) {
        n = {
          codigo,
          nombre: esAux ? a.nombre : (i === 0 ? NOMBRE_CLASE[codigo] ?? `CLASE ${codigo}` : nombres.get(codigo) ?? ""),
          nivel: (i + 1) as NodoComparativo["nivel"],
          padre: i === 0 ? null : niveles[i - 1],
          local: 0,
          ifrs: 0,
          inicialLocal: 0,
          inicialIfrs: 0,
          naturaleza: esAux ? nat : null,
          alertas: esAux ? alertas : [],
          auxiliaresConAlerta: 0,
          auxiliaresConDiferencia: 0,
          tieneHijos: !esAux,
        };
        nodos.set(codigo, n);
      }
      n.local += a.local;
      n.ifrs += a.ifrs;
      n.inicialLocal += a.inicialLocal;
      n.inicialIfrs += a.inicialIfrs;
      if (alertas.length) n.auxiliaresConAlerta++;
      if (conDif) n.auxiliaresConDiferencia++;
    });
  }

  // Orden de árbol: por código, cada padre es prefijo de sus hijos.
  const ordenados = [...nodos.values()].sort((x, y) => (x.codigo < y.codigo ? -1 : x.codigo > y.codigo ? 1 : 0));
  const inicialResultados = ordenados
    .filter((n) => n.nivel === 1 && "4567".includes(n.codigo))
    .reduce((t, n) => ({ local: t.local + n.inicialLocal, ifrs: t.ifrs + n.inicialIfrs }), { local: 0, ifrs: 0 });

  return { desde, hasta, nodos: ordenados, inicialResultados, cargadoEn: local.loadedAt ?? ifrs.loadedAt };
}
