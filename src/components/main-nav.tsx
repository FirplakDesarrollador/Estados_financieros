const SECCIONES = [
  { href: "/balance-general", label: "Situación Financiera", ready: true },
  { href: "/resultados-mensual", label: "Estado de Resultados Mensual", ready: true },
  { href: "/resultados-acumulado", label: "Estado de Resultados Acumulado", ready: true },
  { href: "/", label: "Estado del Costo Mensual", ready: true },
  { href: "/costo-acumulado", label: "Estado del Costo Acumulado", ready: true },
  { href: "/cambios-patrimonio", label: "Estado de Cambios en el Patrimonio", ready: true },
  { href: "/local-vs-ifrs-firplak", label: "Local vs IFRS Firplak", ready: true },
  { href: "/local-vs-ifrs-viventta", label: "Local vs IFRS Viventta", ready: true },
  { href: "/validacion-terceros-firplak", label: "Validación cuentas x tercero Firplak", ready: true },
  { href: "/validacion-terceros-viventta", label: "Validación cuentas x tercero Viventta", ready: true },
];

export function MainNav({ current, anio, mes, empresa }: { current: string; anio?: number; mes?: number; empresa?: string }) {
  const params = new URLSearchParams();
  if (anio && mes) { params.set("anio", String(anio)); params.set("mes", String(mes)); }
  if (empresa && empresa !== "firplak") params.set("empresa", empresa);
  const qs = params.size ? `?${params}` : "";
  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200 bg-white px-8">
      {SECCIONES.map((s) =>
        s.ready ? (
          <a
            key={s.href}
            href={`${s.href}${qs}`}
            className={`border-b-2 px-3 py-3 text-sm font-medium ${
              current === s.href
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {s.label}
          </a>
        ) : (
          <span
            key={s.href}
            title="Próximamente"
            className="cursor-not-allowed border-b-2 border-transparent px-3 py-3 text-sm text-slate-300"
          >
            {s.label}
          </span>
        ),
      )}
    </nav>
  );
}
