import { describe, expect, test as it } from "bun:test";
import {
  dimensoesCanvasAssinatura,
  dimensoesComprimidas,
  formatarTamanho,
} from "./foto-evidencia";

describe("foto de evidência", () => {
  it("reduz foto grande mantendo proporção", () => {
    expect(dimensoesComprimidas(4032, 3024)).toEqual({ largura: 1600, altura: 1200 });
    expect(dimensoesComprimidas(800, 600)).toEqual({ largura: 800, altura: 600 });
  });

  it("formata tamanho para o motorista", () => {
    expect(formatarTamanho(850_000)).toBe("830 KB");
  });
});

describe("canvas da assinatura", () => {
  it("usa largura real do container e DPR", () => {
    expect(dimensoesCanvasAssinatura(318, 160, 2.625)).toEqual({
      largura: 835,
      altura: 420,
      escala: 2.625,
    });
  });

  it("limita DPR extremo", () => {
    expect(dimensoesCanvasAssinatura(318, 160, 5).escala).toBe(3);
  });
});
