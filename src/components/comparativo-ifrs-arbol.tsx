"use client";

import { useMemo, useState } from "react";
import type { Alerta, NodoComparativo } from "@/lib/data/comparativo-ifrs";

// Árbol del comparativo Local vs IFRS: clase → grupo → cuenta → subcuenta → auxiliar, en pesos.
// Balance (1, 2, 3): saldo al cierre. Resultados (4 a 7): movimiento del año.

function pesos(v: number) {
  const r = Math.round(v);
  return (r === 0 ? 0 : r).toLocaleString("es-CO");
}

const TEXTO_ALERTA: Record<Alerta, string> = {
  local: "Local contra naturaleza",
  ifrs: "IFRS contra naturaleza",
  signo: "Signo distinto Local / IFRS",
  inicialLocal: "Local con saldo inicial",
  inicialIfrs: "IFRS con saldo inicial",
};

const ESTILO_NIVEL: Record<NodoComparativo["nivel"], string> = {
  1: "font-bold text-slate-900 bg-slate-100",
  2: "font-semibold text-slate-900 bg-slate-50",
  3: "font-semibold text-slate-800",
  4: "text-slate-700",
  5: "text-slate-600",
};

export function ComparativoIfrsArbol({
  nodos,
  inicialResultados,
}: {
  nodos: NodoComparativo[];
  inicialResultados: { local: number; ifrs: number };
}) {
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set(nodos.filter((n) => n.nivel === 1).map((n) => n.codigo)));
  const [soloDiferencias, setSoloDiferencias] = useState(false);
  const [soloAlertas, setSoloAlertas] = useState(false);
  const [buscar, setBuscar] = useState("");

  const porCodigo = useMemo(() => new Map(nodos.map((n) => [n.codigo, n])), [nodos]);

  const texto = buscar.trim().toLowerCase();
  const filtrando = soloDiferencias || soloAlertas || texto !== "";

  const visibles = useMemo(() => {
    if (filtrando) {
      // Con filtro: los auxiliares que cumplen y todos sus padres, abiertos.
      const incluir = new Set<string>();
      for (const n of nodos) {
        if (n.nivel !== 5) continue;
        if (soloDiferencias && Math.abs(n.ifrs - n.local) < 1) continue;
        if (soloAlertas && n.alertas.length === 0) continue;
        if (texto && !n.codigo.startsWith(texto) && !n.nombre.toLowerCase().includes(texto)) continue;
        for (let c: string | null = n.codigo; c; c = porCodigo.get(c)?.padre ?? null) incluir.add(c);
      }
      return nodos.filter((n) => incluir.has(n.codigo));
    }
    return nodos.filter((n) => {
      for (let p = n.padre; p; p = porCodigo.get(p)?.padre ?? null) if (!abiertos.has(p)) return false;
      return true;
    });
  }, [nodos, porCodigo, abiertos, filtrando, soloDiferencias, soloAlertas, texto]);

  const alternar = (codigo: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev);
      if (s.has(codigo)) s.delete(codigo);
      else s.add(codigo);
      return s;
    });

  const auxiliares = nodos.filter((n) => n.nivel === 5);
  const conDiferencia = auxiliares.filter((n) => Math.abs(n.ifrs - n.local) >= 1).length;
  const conAlerta = auxiliares.filter((n) => n.alertas.length > 0).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tarjeta titulo="Auxiliares con saldo" valor={auxiliares.length.toLocaleString("es-CO")} />
        <Tarjeta titulo="Con diferencia Local / IFRS" valor={conDiferencia.toLocaleString("es-CO")} />
        <Tarjeta titulo="Con alerta de naturaleza" valor={conAlerta.toLocaleString("es-CO")} alerta={conAlerta > 0} />
        <Tarjeta
          titulo="Saldo inicial en resultados Local / IFRS"
          valor={`${pesos(inicialResultados.local)} / ${pesos(inicialResultados.ifrs)}`}
          alerta={Math.abs(inicialResultados.local) >= 1000 || Math.abs(inicialResultados.ifrs) >= 1000}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar cuenta o nombre"
            className="w-56 rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={soloDiferencias} onChange={(e) => setSoloDiferencias(e.target.checked)} />
            Solo con diferencia
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={soloAlertas} onChange={(e) => setSoloAlertas(e.target.checked)} />
            Solo con alerta
          </label>
          {!filtrando && (
            <>
              <button
                type="button"
                className="text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                onClick={() => setAbiertos(new Set(nodos.filter((n) => n.tieneHijos).map((n) => n.codigo)))}
              >
                Expandir todo
              </button>
              <button
                type="button"
                className="text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                onClick={() => setAbiertos(new Set())}
              >
                Contraer todo
              </button>
            </>
          )}
          <span className="ml-auto text-[11px] text-slate-400">
            Cifras en pesos · Clases 1-3: saldo al cierre · Clases 4-7: movimiento del año · Diferencia = IFRS − Local
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse" style={{ minWidth: 980 }}>
            <thead>
              <tr className="border-b border-slate-300 text-xs font-bold text-slate-900">
                <th className="pb-2 text-left">Cuenta</th>
                <th className="w-10 pb-2 text-center" title="Naturaleza esperada: D débito, C crédito">Nat.</th>
                <th className="w-36 pb-2 pr-3 text-right">Local</th>
                <th className="w-36 pb-2 pr-3 text-right">IFRS</th>
                <th className="w-36 pb-2 pr-3 text-right">Diferencia</th>
                <th className="w-52 pb-2 text-left">Alerta</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((n) => {
                const dif = n.ifrs - n.local;
                const abierto = filtrando || abiertos.has(n.codigo);
                return (
                  <tr key={n.codigo} className={`border-b border-slate-100 text-xs ${ESTILO_NIVEL[n.nivel]}`}>
                    <td className="py-1 pr-3" style={{ paddingLeft: (n.nivel - 1) * 16 }}>
                      {n.tieneHijos ? (
                        <button
                          type="button"
                          onClick={() => !filtrando && alternar(n.codigo)}
                          className="inline-flex items-center gap-1 text-left"
                        >
                          <span className="inline-block w-3 text-slate-400">{abierto ? "▾" : "▸"}</span>
                          <span className="tabular-nums text-slate-500">{n.codigo}</span> {n.nombre}
                          {n.auxiliaresConAlerta > 0 && (
                            <span className="ml-1 rounded bg-red-100 px-1 text-[10px] font-semibold text-red-700">
                              {n.auxiliaresConAlerta}
                            </span>
                          )}
                        </button>
                      ) : (
                        <span className="pl-4">
                          <span className="tabular-nums text-slate-400">{n.codigo}</span> {n.nombre}
                        </span>
                      )}
                    </td>
                    <td className="py-1 text-center text-[11px] text-slate-500">{n.naturaleza ?? ""}</td>
                    <Cifra v={n.local} />
                    <Cifra v={n.ifrs} />
                    <td className={`py-1 pr-3 text-right tabular-nums ${Math.abs(dif) >= 1 ? "font-semibold text-amber-700" : "text-slate-300"}`}>
                      {pesos(dif)}
                    </td>
                    <td className="py-1 text-[11px]">
                      {n.alertas.map((a) => (
                        <span
                          key={a}
                          className="mr-1 inline-block rounded bg-red-50 px-1 text-red-700"
                          title={
                            a === "inicialLocal"
                              ? `Saldo al 1 de enero: ${pesos(n.inicialLocal)}`
                              : a === "inicialIfrs"
                                ? `Saldo al 1 de enero: ${pesos(n.inicialIfrs)}`
                                : undefined
                          }
                        >
                          {TEXTO_ALERTA[a]}
                        </span>
                      ))}
                    </td>
                  </tr>
                );
              })}
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                    Ninguna cuenta cumple el filtro.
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
