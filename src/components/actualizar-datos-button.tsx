"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Botón "Actualizar datos": pide a la Reporting API que recargue el balance y las cuentas 14 y 74 desde SAP
// (las dos empresas) y espera a que termine. La carga la hace el SQL Server Agent, que revisa las
// solicitudes cada minuto; la carga en sí dura segundos.

type Estado = "pendiente" | "en_curso" | "ok" | "error";
type Solicitud = { id: number; status: Estado; finishedAt: string | null; message: string | null };

const CADA_MS = 4000; // Cada cuánto se consulta el estado
const MAXIMO_MS = 15 * 60 * 1000; // Se deja de esperar después de esto

function horaCorta(iso: string | null) {
  if (!iso) return "";
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime())
    ? ""
    : fecha.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota" });
}

export function ActualizarDatosButton() {
  const router = useRouter();
  const [estado, setEstado] = useState<"inactivo" | Estado>("inactivo");
  const [aviso, setAviso] = useState("");
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  function terminar(solicitud: Solicitud, reciente: boolean) {
    if (solicitud.status === "ok") {
      setEstado("ok");
      setAviso(reciente ? `Ya estaban actualizados (${horaCorta(solicitud.finishedAt)})` : `Actualizado ${horaCorta(solicitud.finishedAt)}`);
      router.refresh();
    } else {
      setEstado("inactivo");
      setAviso("");
      alert(`No se pudo actualizar la información.\n${solicitud.message ?? ""}`);
    }
  }

  function seguir(id: number, desde: number) {
    temporizador.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/actualizar?id=${id}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { request } = (await res.json()) as { request: Solicitud | null };
        if (!request) throw new Error("La solicitud no existe");
        if (request.status === "ok" || request.status === "error") return terminar(request, false);
        setEstado(request.status);
        if (Date.now() - desde > MAXIMO_MS) {
          setEstado("inactivo");
          alert("La actualización está tardando más de lo normal. Recarga la página en unos minutos.");
          return;
        }
        seguir(id, desde);
      } catch (error) {
        setEstado("inactivo");
        alert(`No se pudo consultar el estado de la actualización.\n${error instanceof Error ? error.message : ""}`);
      }
    }, CADA_MS);
  }

  async function actualizar() {
    setAviso("");
    setEstado("pendiente");
    try {
      const res = await fetch("/api/actualizar", { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { request, created } = (await res.json()) as { request: Solicitud; created: boolean };
      // Una actualización reciente o ya en curso se reutiliza en lugar de pedir otra.
      if (request.status === "ok" || request.status === "error") return terminar(request, !created);
      setEstado(request.status);
      seguir(request.id, Date.now());
    } catch (error) {
      setEstado("inactivo");
      alert(`No se pudo solicitar la actualización. Intenta de nuevo.\n${error instanceof Error ? error.message : ""}`);
    }
  }

  const ocupado = estado === "pendiente" || estado === "en_curso";
  const texto = estado === "pendiente" ? "En cola…" : estado === "en_curso" ? "Actualizando…" : "Actualizar datos";

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={actualizar}
        disabled={ocupado}
        title="Trae de SAP los movimientos nuevos del balance y de las cuentas 14 y 74 (Firplak y Viventta). Tarda alrededor de un minuto."
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <svg
          className={`h-4 w-4 text-sky-600 ${ocupado ? "animate-spin" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.1 15a7 7 0 0012.3 2.3M18.9 9A7 7 0 006.6 6.7" />
        </svg>
        {texto}
      </button>
      {aviso && <span className="mt-1 text-xs text-slate-500">{aviso}</span>}
    </div>
  );
}
