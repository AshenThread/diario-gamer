import { Request, Response } from "express";
import { ErrorLimite, ErrorNoDisponible } from "../errores/erroresHttp";
import { leerNota, reflexionar } from "../servicios/reflexionServicio";
import { opcionesApp } from "../appOpciones";

function texto(valor: string | string[] | undefined): string {
  return typeof valor === "string" ? valor : "";
}

export async function estado(_req: Request, res: Response): Promise<void> {
  const { completarGrok } = opcionesApp(_req.app);
  res.status(200).json({
    disponible: completarGrok !== null,
    funcion: "reflexion",
  });
}

export async function crear(req: Request, res: Response): Promise<void> {
  const opciones = opcionesApp(req.app);
  if (!opciones.completarGrok) {
    throw new ErrorNoDisponible(
      "La reflexión con Grok no está activada en este servidor.",
    );
  }

  const nota = leerNota(req.body);
  const clave = req.ip || "local";
  if (!opciones.permitirReflexion(clave)) {
    throw new ErrorLimite("Demasiadas reflexiones. Espera un minuto.");
  }

  const resultado = await reflexionar(
    texto(req.params.id),
    nota,
    opciones.completarGrok,
  );
  res.status(200).json(resultado);
}
