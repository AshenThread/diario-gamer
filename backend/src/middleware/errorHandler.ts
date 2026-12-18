import { ErrorRequestHandler, Response } from "express";
import mongoose from "mongoose";
import {
  CODIGOS,
  ErrorConflicto,
  ErrorIdInvalido,
  ErrorLimite,
  ErrorNoDisponible,
  ErrorNoEncontrado,
  ErrorServicioExterno,
  ErrorValidacion,
  type CodigoError,
} from "../errores/erroresHttp";

export function enviarError(
  res: Response,
  status: number,
  codigo: CodigoError,
  error: string,
  requestId: string,
  detalles?: string[],
): void {
  const cuerpo: {
    codigo: CodigoError;
    error: string;
    status: number;
    requestId: string;
    detalles?: string[];
  } = { codigo, error, status, requestId };
  if (detalles && detalles.length > 0) {
    cuerpo.detalles = detalles;
  }
  res.status(status).json(cuerpo);
}

function esCuerpoGrande(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { type?: string }).type === "entity.too.large"
  );
}

function esCuerpoJsonInvalido(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const candidato = err as { type?: string; status?: number };
  if (candidato.type === "entity.parse.failed") {
    return true;
  }
  return err instanceof SyntaxError && candidato.status === 400;
}

function esValidacionMongoose(err: unknown): err is {
  name: string;
  errors: Record<string, { message?: string }>;
} {
  if (err instanceof mongoose.Error.ValidationError) {
    return true;
  }
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const candidato = err as {
    name?: string;
    errors?: Record<string, { message?: string }>;
  };
  return (
    candidato.name === "ValidationError" && typeof candidato.errors === "object"
  );
}

function detallesValidacionMongoose(err: {
  errors: Record<string, { message?: string }>;
}): string[] {
  return Object.entries(err.errors).map(([campo, detalle]) => {
    const mensaje = detalle.message ?? "Valor no válido";
    return `${campo}: ${mensaje}`;
  });
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const requestId = req.requestId || "desconocido";

  if (esValidacionMongoose(err)) {
    const detalles = detallesValidacionMongoose(err);
    enviarError(
      res,
      400,
      CODIGOS.VALIDACION,
      "Validación de esquema",
      requestId,
      detalles,
    );
    return;
  }

  if (err instanceof ErrorValidacion) {
    enviarError(
      res,
      400,
      CODIGOS.VALIDACION,
      "Validación de esquema",
      requestId,
      [err.message],
    );
    return;
  }

  if (err instanceof ErrorIdInvalido) {
    enviarError(
      res,
      400,
      CODIGOS.ID_INVALIDO,
      "Id mal formado",
      requestId,
      err.detalles,
    );
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    if (err.kind === "ObjectId" || err.path === "_id") {
      enviarError(res, 400, CODIGOS.ID_INVALIDO, "Id mal formado", requestId);
      return;
    }
    enviarError(
      res,
      400,
      CODIGOS.VALIDACION,
      "Validación de esquema",
      requestId,
      [err.message],
    );
    return;
  }

  if (err instanceof ErrorNoEncontrado) {
    enviarError(res, 404, CODIGOS.NO_ENCONTRADO, err.message, requestId);
    return;
  }

  if (err instanceof ErrorConflicto) {
    enviarError(res, 409, CODIGOS.CONFLICTO, err.message, requestId);
    return;
  }

  if (err instanceof ErrorNoDisponible) {
    enviarError(res, 503, CODIGOS.NO_DISPONIBLE, err.message, requestId);
    return;
  }

  if (err instanceof ErrorLimite) {
    res.setHeader("Retry-After", "60");
    enviarError(res, 429, CODIGOS.LIMITE, err.message, requestId);
    return;
  }

  if (err instanceof ErrorServicioExterno) {
    enviarError(res, 502, CODIGOS.SERVICIO_EXTERNO, err.message, requestId);
    return;
  }

  if (esCuerpoGrande(err)) {
    enviarError(
      res,
      400,
      CODIGOS.VALIDACION,
      "Validación de esquema",
      requestId,
      ["El cuerpo supera el tamaño permitido"],
    );
    return;
  }

  if (esCuerpoJsonInvalido(err)) {
    enviarError(
      res,
      400,
      CODIGOS.VALIDACION,
      "Validación de esquema",
      requestId,
      ["El cuerpo no es JSON válido"],
    );
    return;
  }

  console.error(`[${requestId}] error inesperado`, err);
  enviarError(res, 500, CODIGOS.INESPERADO, "Error inesperado", requestId);
};
