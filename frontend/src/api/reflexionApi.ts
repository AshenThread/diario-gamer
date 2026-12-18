import { ErrorHttp } from "./videojuegosApi";

const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export interface ReflexionDiario {
  reflexion: string;
  sugerencia: string;
  basadaEn: {
    cantidadPartidas: number;
    horasTotales: number;
    sesionesUsadas: number;
  };
}

export async function estadoIa(): Promise<{ disponible: boolean }> {
  const respuesta = await fetch(`${API_ORIGIN}/api/ia`);
  const cuerpo = (await respuesta.json().catch(() => ({}))) as {
    disponible?: boolean;
  };
  if (!respuesta.ok) {
    throw new ErrorHttp(respuesta.status, {});
  }
  return { disponible: cuerpo.disponible === true };
}

export async function pedirReflexion(
  videojuegoId: string,
  nota?: string,
): Promise<ReflexionDiario> {
  const respuesta = await fetch(
    `${API_ORIGIN}/api/videojuegos/${videojuegoId}/reflexion`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nota ? { nota } : {}),
    },
  );
  const cuerpo = (await respuesta
    .json()
    .catch(() => ({}))) as ReflexionDiario & {
    error?: string;
    detalles?: string[];
  };
  if (!respuesta.ok) {
    throw new ErrorHttp(respuesta.status, cuerpo);
  }
  return cuerpo;
}
