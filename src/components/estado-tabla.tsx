import type { ColumnaInforme, FilaInforme } from "@/lib/informe/modelo";
import { formatPorcentaje } from "@/lib/format";

// Tabla de un estado financiero con la estructura del informe de Junta (la misma del Excel) y el
// estilo de la Situación Financiera: código, concepto, cifras en miles y porcentajes sin signo %.

function miles(value: number): string {
  const scaled = Math.round(value / 1000);
  return (scaled === 0 ? 0 : scaled).toLocaleString("es-CO"); // evita "-0"
}

export function EstadoTabla({
  columnas,
  filas,
  conCodigo = false,
  tituloConcepto,
  anchoMinimo = 900,
  compacto = false,
}: {
  columnas: ColumnaInforme[];
  filas: FilaInforme[];
  conCodigo?: boolean;
  tituloConcepto?: string;
  anchoMinimo?: number;
  // Columnas de cifras con ancho fijo: para estados con pocas columnas (costo).
  compacto?: boolean;
}) {
  const totalColumnas = columnas.length + (conCodigo ? 2 : 1);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="mb-3 text-[11px] text-slate-400">Cifras en miles de pesos</p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse" style={{ minWidth: anchoMinimo }}>
          <thead>
            <tr className="align-bottom">
              {conCodigo && <th className="pb-2" />}
              <th className="pb-2 text-left text-xs font-bold text-slate-900">{tituloConcepto}</th>
              {columnas.map((c, i) => (
                <th
                  key={i}
                  className={`pb-2 pr-3 text-right text-xs font-bold text-slate-900 ${compacto ? (c.tipo === "pct" ? "w-16" : "w-28") : c.tipo === "pct" ? "w-16" : ""}`}
                >
                  {c.arriba && <div className="text-[10px] uppercase tracking-wide text-slate-500">{c.arriba}</div>}
                  {c.abajo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => {
              if (f.tipo === "espacio") {
                return (
                  <tr key={i}>
                    <td colSpan={totalColumnas} className="h-3" />
                  </tr>
                );
              }
              if (f.tipo === "seccion") {
                return (
                  <tr key={i}>
                    {conCodigo && <td />}
                    <td colSpan={columnas.length + 1} className="pt-1 pb-1 text-xs font-bold text-slate-900">
                      {f.label}
                    </td>
                  </tr>
                );
              }

              const peso = f.tipo === "detalle" ? "text-slate-600" : "font-semibold text-slate-900";
              const fondo = f.tipo === "utilidad" ? "bg-slate-100" : f.tipo === "total" ? "bg-slate-50" : "";
              const linea =
                f.tipo === "utilidad"
                  ? "border-b-4 border-double border-slate-500"
                  : f.tipo === "total" || f.tipo === "subtotal"
                    ? "border-t border-slate-300"
                    : "";

              return (
                <tr key={i}>
                  {conCodigo && (
                    <td className={`py-1 pr-2 text-[11px] tabular-nums text-slate-400 ${fondo}`}>{f.codigo}</td>
                  )}
                  <td className={`py-1 pr-3 text-xs ${peso} ${fondo} ${f.tipo === "detalle" ? "pl-2" : ""}`}>{f.label}</td>
                  {columnas.map((c, j) => {
                    const v = f.celdas[j];
                    const texto = v === null || v === undefined ? "" : c.tipo === "pct" ? formatPorcentaje(v) : miles(v);
                    const negativo = v !== null && v !== undefined && texto !== "" && v < 0 && texto !== "0" && texto !== "0,00";
                    return (
                      <td
                        key={j}
                        className={`py-1 pr-3 text-right tabular-nums ${c.tipo === "pct" ? "text-[11px]" : "text-xs"} ${peso} ${fondo} ${linea}`}
                      >
                        <span className={negativo ? "text-red-600" : ""}>{texto}</span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
