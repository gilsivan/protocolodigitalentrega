import { describe, expect, test } from "bun:test";
import { assinaturaEstaSalva, assinaturaPendente } from "./assinatura-estado";

describe("estado da assinatura", () => {
  test("salva no aparelho libera a conclusão", () => {
    expect(assinaturaEstaSalva("salva-local")).toBe(true);
    expect(assinaturaPendente(true, "salva-local", false)).toBe(false);
  });

  test("desenho sem salvar trava, limpar destrava", () => {
    expect(assinaturaPendente(true, "idle", false)).toBe(true);
    expect(assinaturaPendente(true, "erro", false)).toBe(true);
    expect(assinaturaPendente(false, "idle", false)).toBe(false);
  });

  test("dispensa explícita destrava mesmo com erro", () => {
    expect(assinaturaPendente(true, "erro", true)).toBe(false);
  });
});
