import { ComparativoIfrsPagina } from "@/components/comparativo-ifrs-pagina";

export default async function LocalVsIfrsFirplakPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; mes?: string }>;
}) {
  return (
    <ComparativoIfrsPagina current="/local-vs-ifrs-firplak" empresa="firplak" empresaApi="firplak" params={await searchParams} />
  );
}
