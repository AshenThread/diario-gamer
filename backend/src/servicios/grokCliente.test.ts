import { describe, expect, it, vi } from "vitest";
import { ErrorServicioExterno } from "../errores/erroresHttp";
import {
  MODELO_GROK_DEFECTO,
  URL_CHAT_GROK,
  claveGrokDesdeEntorno,
  crearCompletarGrok,
  modeloGrokDesdeEntorno,
} from "./grokCliente";

const CLAVE = "xai-clave-de-prueba";

function respuestaJson(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("entorno", () => {
  it("trata la clave vacía como ausente y usa grok-4.7", () => {
    expect(claveGrokDesdeEntorno({})).toBeNull();
    expect(claveGrokDesdeEntorno({ XAI_API_KEY: "  " })).toBeNull();
    expect(claveGrokDesdeEntorno({ XAI_API_KEY: "abc" })).toBe("abc");
    expect(modeloGrokDesdeEntorno({})).toBe(MODELO_GROK_DEFECTO);
    expect(modeloGrokDesdeEntorno({ XAI_MODEL: "grok-4.7" })).toBe("grok-4.7");
  });
});

describe("crearCompletarGrok", () => {
  it("llama al endpoint de chat completions y lee el texto", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      respuestaJson({
        choices: [{ message: { content: '{"reflexion":"hola"}' } }],
      }),
    );
    const completar = crearCompletarGrok({
      apiKey: CLAVE,
      fetchImpl,
    });

    await expect(completar([{ role: "user", content: "datos" }])).resolves.toBe(
      '{"reflexion":"hola"}',
    );

    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(URL_CHAT_GROK);
    expect(new Headers(init.headers).get("authorization")).toBe(
      `Bearer ${CLAVE}`,
    );
    const cuerpo = JSON.parse(String(init.body)) as { model: string };
    expect(cuerpo.model).toBe("grok-4.7");
  });

  it("no incluye la clave cuando Grok responde mal o tarda", async () => {
    const fallo = vi
      .fn()
      .mockResolvedValue(respuestaJson({ error: CLAVE }, 401));
    const completar = crearCompletarGrok({ apiKey: CLAVE, fetchImpl: fallo });
    await expect(
      completar([{ role: "user", content: "x" }]),
    ).rejects.toBeInstanceOf(ErrorServicioExterno);
    await expect(
      completar([{ role: "user", content: "x" }]),
    ).rejects.not.toThrow(CLAVE);

    const timeout = Object.assign(new Error("tiempo"), {
      name: "TimeoutError",
    });
    const lento = vi.fn().mockRejectedValue(timeout);
    const conTiempo = crearCompletarGrok({ apiKey: CLAVE, fetchImpl: lento });
    await expect(conTiempo([{ role: "user", content: "x" }])).rejects.toThrow(
      /tardó demasiado/,
    );
  });
});
