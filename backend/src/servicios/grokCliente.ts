import { ErrorServicioExterno } from "../errores/erroresHttp";

export const URL_CHAT_GROK = "https://api.x.ai/v1/chat/completions";
export const MODELO_GROK_DEFECTO = "grok-4.7";
export const TIMEOUT_GROK_MS = 15_000;

export interface MensajeGrok {
  role: "system" | "user";
  content: string;
}

export type CompletarGrok = (mensajes: MensajeGrok[]) => Promise<string>;

export function claveGrokDesdeEntorno(
  entorno: NodeJS.ProcessEnv = process.env,
): string | null {
  const clave = entorno.XAI_API_KEY?.trim() ?? "";
  return clave.length > 0 ? clave : null;
}

export function modeloGrokDesdeEntorno(
  entorno: NodeJS.ProcessEnv = process.env,
): string {
  const modelo = entorno.XAI_MODEL?.trim() ?? "";
  return modelo.length > 0 ? modelo : MODELO_GROK_DEFECTO;
}

export function crearCompletarGrok(opciones: {
  apiKey: string;
  modelo?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): CompletarGrok {
  const fetchImpl = opciones.fetchImpl ?? fetch;
  const modelo = opciones.modelo ?? MODELO_GROK_DEFECTO;
  const timeoutMs = opciones.timeoutMs ?? TIMEOUT_GROK_MS;
  const apiKey = opciones.apiKey;

  return async (mensajes) => {
    let respuesta: Response;
    try {
      respuesta = await fetchImpl(URL_CHAT_GROK, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelo,
          temperature: 0.4,
          max_tokens: 500,
          stream: false,
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "reflexion_diario",
              strict: true,
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["reflexion", "sugerencia"],
                properties: {
                  reflexion: { type: "string" },
                  sugerencia: { type: "string" },
                },
              },
            },
          },
          messages: mensajes,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const nombre = error instanceof Error ? error.name : "";
      if (nombre === "TimeoutError" || nombre === "AbortError") {
        throw new ErrorServicioExterno("Grok tardó demasiado en responder.");
      }
      throw new ErrorServicioExterno("No se pudo contactar a Grok.");
    }

    if (!respuesta.ok) {
      throw new ErrorServicioExterno("Grok no pudo redactar la reflexión.");
    }

    let cuerpo: unknown;
    try {
      cuerpo = await respuesta.json();
    } catch {
      throw new ErrorServicioExterno("Grok devolvió una respuesta ilegible.");
    }

    const texto = leerContenido(cuerpo);
    if (!texto) {
      throw new ErrorServicioExterno("Grok devolvió una reflexión vacía.");
    }
    return texto;
  };
}

function leerContenido(cuerpo: unknown): string {
  if (cuerpo === null || typeof cuerpo !== "object") {
    return "";
  }
  const choices = (cuerpo as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return "";
  }
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  const content = message?.content;
  return typeof content === "string" ? content : "";
}
