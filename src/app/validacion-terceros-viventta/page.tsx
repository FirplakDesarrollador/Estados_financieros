import { ValidacionTercerosPagina } from "@/components/validacion-terceros-pagina";

// Traer todos los saldos por tercero puede tomar más de los 10-15 s por defecto.
export const maxDuration = 60;

export default async function ValidacionTercerosViventtaPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; mes?: string }>;
}) {
  return (
    <ValidacionTercerosPagina current="/validacion-terceros-viventta" empresa="empresa2" empresaApi="viventta" params={await searchParams} />
  );
}
