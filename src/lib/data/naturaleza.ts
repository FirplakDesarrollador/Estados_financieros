// Naturaleza contable de las cuentas auxiliares y alerta de saldo contrario. La usan el comparativo
// Local vs IFRS y la validación de cuentas por tercero.

export type Naturaleza = "D" | "C";

// Saldos por debajo de esto (en pesos) no generan alerta: ajustes al peso y redondeos.
export const UMBRAL_ALERTA = 1000;

/* Naturaleza de un auxiliar. Por clase: 1, 5, 6, 7 y 8 débito; 2, 3, 4 y 9 crédito. Excepciones:
   - Correctoras del activo (crédito): depreciación, deterioro, provisiones y amortización acumuladas.
   - Devoluciones en ventas (débito) dentro de la clase 4.
   - Cuentas de orden por contra: 84-86 crédito, 94-96 débito.
   - Sin naturaleza fija (no se evalúan): resultados del ejercicio y anteriores (36, 37), ganancias y
     pérdidas (59), adopción por primera vez (3910), traslados entre áreas o a costos (van en los dos
     sentidos) e IVA por pagar 2408 salvo el generado (240805), que mezcla descontables y retenciones. */
const SIN_NATURALEZA = ["36", "37", "59", "3910"];
const CORRECTORAS_ACTIVO_PREFIJO = ["1399", "1499", "1592", "1597", "1598", "1599", "1699", "1799", "1899", "1999"];
const CORRECTORAS_ACTIVO_NOMBRE = /DETERIOR|DEPRECIACI|AMORTIZACI|PROVISI|^D\.\s?A\.?\s/i;
const DEVOLUCIONES = /DEVOLUC|^DEV[.\s]/i;

export function naturalezaDe(cuenta: string, nombre: string): Naturaleza | null {
  const n = nombre.trim();
  if (SIN_NATURALEZA.some((p) => cuenta.startsWith(p))) return null;
  if (/TRASLADO|^TRAS[.\s]/i.test(n)) return null;
  if (cuenta.startsWith("2408")) return cuenta.startsWith("240805") ? "C" : null;
  const clase = cuenta[0];
  if (clase === "1" && (CORRECTORAS_ACTIVO_PREFIJO.some((p) => cuenta.startsWith(p)) || CORRECTORAS_ACTIVO_NOMBRE.test(n))) return "C";
  if (clase === "4" && (cuenta.startsWith("4175") || cuenta.startsWith("4275") || DEVOLUCIONES.test(n))) return "D";
  const grupo = cuenta.slice(0, 2);
  if (["84", "85", "86"].includes(grupo)) return "C";
  if (["94", "95", "96"].includes(grupo)) return "D";
  return "15678".includes(clase) ? "D" : "C";
}

export function contraNaturaleza(saldo: number, nat: Naturaleza | null) {
  if (nat === null || Math.abs(saldo) < UMBRAL_ALERTA) return false;
  return nat === "D" ? saldo < 0 : saldo > 0;
}


/* Qué saldo se revisa. Balance (clases 1, 2, 3 y las de orden 8, 9): el saldo al cierre. Resultados
   (4, 5, 6, 7): solo el movimiento del año, porque estas cuentas se cierran cada 31 de diciembre y no
   deben arrancar el año con saldo; si lo traen, es una alerta aparte (ver tieneSaldoInicialIndebido). */
export function esCuentaDeResultado(cuenta: string) {
  return "4567".includes(cuenta[0]);
}

export function saldoARevisar(cuenta: string, t: { closingBalance: number; periodMovement: number }) {
  return esCuentaDeResultado(cuenta) ? t.periodMovement : t.closingBalance;
}

// Cuenta de resultado con saldo inicial al 1 de enero: el cierre del año anterior quedó incompleto.
export function tieneSaldoInicialIndebido(cuenta: string, saldoInicial: number) {
  return esCuentaDeResultado(cuenta) && Math.abs(saldoInicial) >= UMBRAL_ALERTA;
}
