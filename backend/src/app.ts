import cors from "cors";
import express from "express";
import { CODIGOS } from "./errores/erroresHttp";
import { errorHandler, enviarError } from "./middleware/errorHandler";
import { logger } from "./middleware/logger";
import { requestId } from "./middleware/requestId";
import { asyncHandler } from "./rutas/asyncHandler";
import { estado as estadoIa } from "./controladores/reflexionControlador";
import { videojuegoRutas } from "./rutas/videojuegoRutas";
import { partidaRutas } from "./rutas/partidaRutas";
import { metaRutas } from "./rutas/metaRutas";
import { fijarOpciones } from "./appOpciones";
import {
  claveGrokDesdeEntorno,
  crearCompletarGrok,
  modeloGrokDesdeEntorno,
  type CompletarGrok,
} from "./servicios/grokCliente";
import { crearLimite } from "./servicios/limitePeticiones";

const LIMITE_REFLEXION = { ventanaMs: 60_000, max: 8 };
const TAMANO_JSON = "64kb";

export interface OpcionesApp {
  completarGrok?: CompletarGrok | null;
  permitirReflexion?: (clave: string) => boolean;
}

export function crearApp(
  corsOrigin: string,
  opciones: OpcionesApp = {},
): express.Express {
  const app = express();
  const clave = claveGrokDesdeEntorno();
  const completarGrok =
    opciones.completarGrok !== undefined
      ? opciones.completarGrok
      : clave
        ? crearCompletarGrok({
            apiKey: clave,
            modelo: modeloGrokDesdeEntorno(),
          })
        : null;

  fijarOpciones(app, {
    completarGrok,
    permitirReflexion:
      opciones.permitirReflexion ?? crearLimite(LIMITE_REFLEXION),
  });

  app.use(requestId);
  app.use(logger);
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: TAMANO_JSON }));

  // Vida del proceso, sin MongoDB. Render sigue en /api/videojuegos (render.yaml).
  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.get("/api/ia", asyncHandler(estadoIa));

  app.use("/api/videojuegos", videojuegoRutas);
  app.use("/api/partidas", partidaRutas);
  app.use("/api/metas", metaRutas);

  app.use((req, res) => {
    enviarError(
      res,
      404,
      CODIGOS.NO_ENCONTRADO,
      "Ruta no encontrada",
      req.requestId,
    );
  });

  app.use(errorHandler);
  return app;
}
