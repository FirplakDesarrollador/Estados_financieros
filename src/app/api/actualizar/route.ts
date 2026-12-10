import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  COOKIE_VERSION_DATOS,
  consultarActualizacion,
  limpiarCache,
  solicitarActualizacion,
  type SolicitudActualizacion,
} from "@/lib/reporting-api";

// Botón "Actualizar datos": POST pide la actualización y GET (?id=) la sigue. El middleware ya exige sesión;
// el token de la Reporting API solo se usa aquí, en el servidor.

// Cuando la actualización terminó bien, los datos en caché ya no sirven: se vacía la caché de esta instancia
// y la cookie de versión hace que las páginas de este usuario consulten de nuevo en cualquier instancia.
async function marcarDatosNuevos(solicitud: SolicitudActualizacion | null) {
  if (solicitud?.status !== "ok" || !solicitud.finishedAt) return;
  const cookieStore = await cookies();
  if (cookieStore.get(COOKIE_VERSION_DATOS)?.value === solicitud.finishedAt) return;
  limpiarCache();
  cookieStore.set(COOKIE_VERSION_DATOS, solicitud.finishedAt, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24,
  });
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const resultado = await solicitarActualizacion(user?.email ?? null);
    await marcarDatosNuevos(resultado.request);
    return NextResponse.json(resultado, { status: 202 });
  } catch (error) {
    console.error("Error al solicitar la actualización de datos", error);
    return NextResponse.json({ error: "No se pudo solicitar la actualización. Intenta de nuevo." }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  const idTexto = request.nextUrl.searchParams.get("id");
  const id = idTexto ? Number(idTexto) : undefined;
  if (idTexto && (!Number.isInteger(id) || (id as number) < 1)) {
    return NextResponse.json({ error: "id no válido" }, { status: 400 });
  }
  try {
    const resultado = await consultarActualizacion(id);
    await marcarDatosNuevos(resultado.request);
    return NextResponse.json(resultado);
  } catch (error) {
    console.error("Error al consultar la actualización de datos", error);
    return NextResponse.json({ error: "No se pudo consultar el estado de la actualización." }, { status: 502 });
  }
}
