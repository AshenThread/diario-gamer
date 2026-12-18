import type { Application } from "express";
import type { CompletarGrok } from "./servicios/grokCliente";

export interface DependenciasApp {
  completarGrok: CompletarGrok | null;
  permitirReflexion: (clave: string) => boolean;
}

const dependencias = new WeakMap<Application, DependenciasApp>();

export function fijarOpciones(app: Application, valor: DependenciasApp): void {
  dependencias.set(app, valor);
}

export function opcionesApp(app: Application): DependenciasApp {
  const valor = dependencias.get(app);
  if (!valor) {
    throw new Error("La app no tiene las opciones de reflexión");
  }
  return valor;
}
