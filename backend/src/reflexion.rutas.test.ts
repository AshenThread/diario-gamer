import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "./app";
import { ErrorNoEncontrado } from "./errores/erroresHttp";

vi.mock("./servicios/videojuegoServicio", () => ({
  obtenerPorId: vi.fn(),
  listar: vi.fn(),
  crear: vi.fn(),
  actualizar: vi.fn(),
  eliminar: vi.fn(),
  actualizarLogro: vi.fn(),
}));

vi.mock("./servicios/partidaServicio", () => ({
  listar: vi.fn(),
  listarPorVideojuego: vi.fn(),
  crear: vi.fn(),
  eliminar: vi.fn(),
  resumen: vi.fn(),
}));

vi.mock("./servicios/progresoServicio", () => ({
  progresoSemanal: vi.fn(),
}));

vi.mock("./servicios/metaServicio", () => ({
  crear: vi.fn(),
  obtenerPorId: vi.fn(),
  listarPorVideojuego: vi.fn(),
  actualizar: vi.fn(),
  desactivar: vi.fn(),
  metaActivaDe: vi.fn(),
}));

import { listarPorVideojuego, resumen } from "./servicios/partidaServicio";
import { progresoSemanal } from "./servicios/progresoServicio";
import { obtenerPorId } from "./servicios/videojuegoServicio";

const ID = "507f1f77bcf86cd799439011";
const ORIGEN = "http://localhost:5174";

vi.spyOn(console, "log").mockImplementation(() => {});
vi.spyOn(console, "error").mockImplementation(() => {});

function datosDeSesion(): void {
  vi.mocked(obtenerPorId).mockResolvedValue({
    nombre: "Hades",
    genero: "Roguelike",
    plataforma: "PC",
    estado: "jugando",
  } as never);
  vi.mocked(listarPorVideojuego).mockResolvedValue([
    {
      fecha: new Date("2026-11-04T17:00:00.000Z"),
      duracionMinutos: 45,
      porcentajeAvance: 20,
    },
  ] as never);
  vi.mocked(resumen).mockResolvedValue({
    horasTotales: 0.75,
    cantidadPartidas: 1,
    fechaUltimaSesion: new Date("2026-11-04T17:00:00.000Z"),
    avanceActual: 20,
  } as never);
  vi.mocked(progresoSemanal).mockResolvedValue({
    semana: { inicio: "2026-11-02", fin: "2026-11-08" },
    meta: null,
    horasSemana: 0.8,
    porcentajeHoras: null,
    diasJugadosSemana: 1,
    rachaActual: 1,
    mejorRacha: 1,
    hitos: [],
  } as never);
}

beforeEach(() => {
  vi.mocked(obtenerPorId).mockReset();
  vi.mocked(listarPorVideojuego).mockReset();
  vi.mocked(resumen).mockReset();
  vi.mocked(progresoSemanal).mockReset();
});

describe("reflexión HTTP", () => {
  it("informa que Grok no está y responde 503 sin consultar el diario", async () => {
    const previa = process.env.XAI_API_KEY;
    delete process.env.XAI_API_KEY;
    const app = crearApp(ORIGEN);
    if (previa === undefined) {
      delete process.env.XAI_API_KEY;
    } else {
      process.env.XAI_API_KEY = previa;
    }

    const estado = await request(app).get("/api/ia").expect(200);
    expect(estado.body).toEqual({ disponible: false, funcion: "reflexion" });

    const res = await request(app)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .send({})
      .expect(503);
    expect(res.body.codigo).toBe("NO_DISPONIBLE");
    expect(JSON.stringify(res.body)).not.toMatch(/xai-|sk-/);
    expect(obtenerPorId).not.toHaveBeenCalled();
  });

  it("devuelve la reflexión cuando el cliente de Grok está simulado", async () => {
    datosDeSesion();
    const completar = vi.fn().mockResolvedValue(
      JSON.stringify({
        reflexion: "Una sesión corta y el avance ya se nota.",
        sugerencia: "Repite 25 minutos mañana.",
      }),
    );
    const app = crearApp(ORIGEN, {
      completarGrok: completar,
      permitirReflexion: () => true,
    });

    const res = await request(app)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .send({ nota: "me quedé en el jefe" })
      .expect(200);

    expect(res.body.reflexion).toMatch(/sesión corta/);
    expect(res.body.basadaEn.sesionesUsadas).toBe(1);
    expect(completar).toHaveBeenCalledOnce();
    const estado = await request(app).get("/api/ia").expect(200);
    expect(estado.body.disponible).toBe(true);
  });

  it("responde 429, 400 y 404 sin llamar a Grok", async () => {
    const completar = vi.fn();
    const limitado = crearApp(ORIGEN, {
      completarGrok: completar,
      permitirReflexion: () => false,
    });
    const limite = await request(limitado)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .send({})
      .expect(429);
    expect(limite.body.codigo).toBe("LIMITE");
    expect(limite.headers["retry-after"]).toBe("60");

    const validar = crearApp(ORIGEN, {
      completarGrok: completar,
      permitirReflexion: () => true,
    });
    const larga = await request(validar)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .send({ nota: "a".repeat(281) })
      .expect(400);
    expect(larga.body.codigo).toBe("VALIDACION");

    vi.mocked(obtenerPorId).mockResolvedValue({ nombre: "Hades" } as never);
    vi.mocked(listarPorVideojuego).mockResolvedValue([] as never);
    const vacio = await request(validar)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .send({})
      .expect(400);
    expect(vacio.body.detalles?.[0]).toMatch(/sesión/);

    vi.mocked(obtenerPorId).mockRejectedValue(
      new ErrorNoEncontrado("Videojuego no encontrado"),
    );
    const ausente = await request(validar)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .expect(404);
    expect(ausente.body.codigo).toBe("NO_ENCONTRADO");
    expect(completar).not.toHaveBeenCalled();
  });

  it("rechaza un cuerpo más grande que el límite", async () => {
    const app = crearApp(ORIGEN, { completarGrok: null });
    const res = await request(app)
      .post(`/api/videojuegos/${ID}/reflexion`)
      .send({ nota: "a".repeat(70_000) })
      .expect(400);
    expect(res.body.codigo).toBe("VALIDACION");
    expect(res.body.detalles).toEqual(["El cuerpo supera el tamaño permitido"]);
  });
});
