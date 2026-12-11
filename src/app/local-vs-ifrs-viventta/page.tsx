import { ComparativoIfrsPagina } from "@/components/comparativo-ifrs-pagina";

export default async function LocalVsIfrsViventtaPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; mes?: string }>;
}) {
  return (
    <ComparativoIfrsPagina current="/local-vs-ifrs-viventta" empresa="empresa2" empresaApi="viventta" params={await searchParams} />
  );
}
