import { describe, expect, it } from "vitest";
import { crearLimite } from "./limitePeticiones";

describe("crearLimite", () => {
  it("deja pasar hasta el máximo dentro de la ventana", () => {
    const permitir = crearLimite({ ventanaMs: 60_000, max: 2 });
    const ahora = 1_000_000;
    expect(permitir("a", ahora)).toBe(true);
    expect(permitir("a", ahora + 10)).toBe(true);
    expect(permitir("a", ahora + 20)).toBe(false);
    expect(permitir("b", ahora + 20)).toBe(true);
  });

  it("vuelve a permitir cuando la ventana expira", () => {
    const permitir = crearLimite({ ventanaMs: 1_000, max: 1 });
    expect(permitir("a", 0)).toBe(true);
    expect(permitir("a", 500)).toBe(false);
    expect(permitir("a", 1_000)).toBe(true);
  });
});
