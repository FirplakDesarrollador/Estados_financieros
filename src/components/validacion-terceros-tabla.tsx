"use client";

import { Fragment, useMemo, useState } from "react";
import type { CuentaConAlertas } from "@/lib/data/validacion-terceros";

// Cuentas auxiliares con terceros cuyo saldo va contra la naturaleza de la cuenta. Cada cuenta se abre
// para ver sus terceros en alerta. Cifras en pesos.

function pesos(v: number) {
  const r = Math.round(v);
  return (r === 0 ? 0 : r).toLocaleString("es-CO");
}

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

export function ValidacionTercerosTabla({
  cuentas,
  gruposTercero,
  filasEvaluadas,
}: {
  cuentas: CuentaConAlertas[];
  gruposTercero: string[];
  filasEvaluadas: number;
}) {
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [buscar, setBuscar] = useState("");
  const [grupo, setGrupo] = useState("");
  const [clase, setClase] = useState("");

  const texto = buscar.trim().toLowerCase();

  // Filtro: por clase, grupo de tercero y texto (cuenta, nombre de cuenta, tercero, código o NIT).
  const visibles = useMemo(() => {
    return cuentas
      .filter((c) => !clase || c.cuenta.startsWith(clase))
      .map((c) => {
        const cuentaCoincide = texto !== "" && (c.cuenta.startsWith(texto) || c.nombre.toLowerCase().includes(texto));
        const terceros = c.terceros.filter(
          (t) =>
            (!grupo || t.group === grupo) &&
            (!texto ||
              cuentaCoincide ||
              t.name.toLowerCase().includes(texto) ||
              t.code.toLowerCase().includes(texto) ||
              (t.nit ?? "").toLowerCase().includes(texto)),
        );
        return { ...c, terceros };
      })
      .filter((c) => c.terceros.length > 0);
  }, [cuentas, clase, grupo, texto]);

  const filtrando = texto !== "" || grupo !== "";
  const totalAlertas = cuentas.reduce((s, c) => s + c.terceros.length, 0);
  const alertasVisibles = visibles.reduce((s, c) => s + c.terceros.length, 0);
  const clases = Array.from(new Set(cuentas.map((c) => c.cuenta[0]))).sort();

  const alternar = (cuenta: string) =>
    setAbiertas((prev) => {
      const s = new Set(prev);
      if (s.has(cuenta)) s.delete(cuenta);
      else s.add(cuenta);
      return s;
    });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tarjeta titulo="Saldos cuenta × tercero evaluados" valor={filasEvaluadas.toLocaleString("es-CO")} />
        <Tarjeta titulo="Terceros con alerta de naturaleza" valor={totalAlertas.toLocaleString("es-CO")} alerta={totalAlertas > 0} />
        <Tarjeta titulo="Cuentas afectadas" valor={cuentas.length.toLocaleString("es-CO")} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar cuenta, tercero o NIT"
            className="w-64 rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <select value={clase} onChange={(e) => setClase(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-xs">
            <option value="">Todas las clases</option>
            {clases.map((c) => (
              <option key={c} value={c}>
                {c} {NOMBRE_CLASE[c] ?? ""}
              </option>
            ))}
          </select>
          {gruposTercero.length > 1 && (
            <select value={grupo} onChange={(e) => setGrupo(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-xs">
              <option value="">Todos los grupos de tercero</option>
              {gruposTercero.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
          {!filtrando && (
            <>
              <button
                type="button"
                className="text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                onClick={() => setAbiertas(new Set(visibles.map((c) => c.cuenta)))}
              >
                Expandir todo
              </button>
              <button
                type="button"
                className="text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                onClick={() => setAbiertas(new Set())}
              >
                Contraer todo
              </button>
            </>
          )}
          <span className="ml-auto text-[11px] text-slate-400">
            {alertasVisibles.toLocaleString("es-CO")} terceros en {visibles.length.toLocaleString("es-CO")} cuentas · Cifras en pesos
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse" style={{ minWidth: 1100 }}>
            <thead>
              <tr className="border-b border-slate-300 text-xs font-bold text-slate-900">
                <th className="pb-2 text-left">Cuenta / Tercero</th>
                <th className="w-40 pb-2 text-left">Grupo</th>
                <th className="w-10 pb-2 text-center" title="Naturaleza de la cuenta: D débito, C crédito">Nat.</th>
                <th className="w-32 pb-2 pr-3 text-right">Saldo inicial</th>
                <th className="w-32 pb-2 pr-3 text-right">Débito</th>
                <th className="w-32 pb-2 pr-3 text-right">Crédito</th>
                <th className="w-32 pb-2 pr-3 text-right">Saldo final</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((c, i) => {
                const abierta = filtrando || abiertas.has(c.cuenta);
                const encabezado = i === 0 || c.cuenta[0] !== visibles[i - 1].cuenta[0];
                const suma = (k: "openingBalance" | "debit" | "credit" | "closingBalance") =>
                  c.terceros.reduce((s, t) => s + t[k], 0);
                return (
                  <Fragment key={c.cuenta}>
                    {encabezado && (
                      <tr className="bg-slate-100 text-xs font-bold text-slate-900">
                        <td colSpan={7} className="py-1 pl-1">
                          {c.cuenta[0]} {NOMBRE_CLASE[c.cuenta[0]] ?? ""}
                        </td>
                      </tr>
                    )}
                    <tr className="border-b border-slate-100 text-xs font-semibold text-slate-900">
                      <td className="py-1 pr-3">
                        <button type="button" onClick={() => !filtrando && alternar(c.cuenta)} className="inline-flex items-center gap-1 text-left">
                          <span className="inline-block w-3 text-slate-400">{abierta ? "▾" : "▸"}</span>
                          <span className="tabular-nums text-slate-500">{c.cuenta}</span> {c.nombre}
                          <span
                            className="ml-1 rounded bg-red-100 px-1 text-[10px] font-semibold text-red-700"
                            title={`Saldo de la cuenta con todos sus terceros: ${pesos(c.saldoCuenta)}`}
                          >
                            {c.terceros.length} de {c.tercerosCuenta}
                          </span>
                        </button>
                      </td>
                      <td />
                      <td className="py-1 text-center text-[11px] text-slate-500">{c.naturaleza}</td>
                      <Cifra v={suma("openingBalance")} />
                      <Cifra v={suma("debit")} />
                      <Cifra v={suma("credit")} />
                      <Cifra v={suma("closingBalance")} />
                    </tr>
                    {abierta &&
                      c.terceros.map((t) => (
                        <tr key={t.code} className="border-b border-slate-50 text-xs text-slate-600">
                          <td className="py-1 pr-3 pl-8">
                            {t.name}
                            <span className="ml-2 text-[11px] text-slate-400">
                              {t.nit ?? t.code}
                            </span>
                          </td>
                          <td className="py-1 text-[11px] text-slate-500">{t.group}</td>
                          <td />
                          <Cifra v={t.openingBalance} />
                          <Cifra v={t.debit} />
                          <Cifra v={t.credit} />
                          <td className="py-1 pr-3 text-right font-semibold tabular-nums text-red-600">{pesos(t.closingBalance)}</td>
                        </tr>
                      ))}
                  </Fragment>
                );
              })}
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                    Ningún tercero cumple el filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Cifra({ v }: { v: number }) {
  return <td className={`py-1 pr-3 text-right tabular-nums ${v < -0.5 ? "text-red-600" : ""}`}>{pesos(v)}</td>;
}

function Tarjeta({ titulo, valor, alerta = false }: { titulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${alerta ? "text-red-600" : "text-slate-900"}`}>{valor}</p>
    </div>
  );
}
