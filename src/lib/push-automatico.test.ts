import { describe, expect, test } from "bun:test";
import { resumirResultadosPush } from "./push-automatico";

describe("resumirResultadosPush", () => {
  test("sem resultados retorna null", () => {
    expect(resumirResultadosPush(undefined)).toBeNull();
    expect(resumirResultadosPush([])).toBeNull();
  });

  test("enviado sem falhas", () => {
    const r = resumirResultadosPush([{ status: "enviado", enviados: 2, falhas: 0, tokensAlvo: 2 }]);
    expect(r?.status).toBe("enviado");
    expect(r?.enviados).toBe(2);
  });

  test("parcial quando algum aparelho falha", () => {
    const r = resumirResultadosPush([
      { status: "obsoleto", enviados: 0, falhas: 0, tokensAlvo: 0 },
      { status: "parcial", enviados: 1, falhas: 1, tokensAlvo: 2 },
    ]);
    expect(r?.status).toBe("parcial");
    expect(r?.tokensAlvo).toBe(2);
  });

  test("sem tokens preserva o status final", () => {
    const r = resumirResultadosPush([{ status: "sem_tokens", enviados: 0, falhas: 0, tokensAlvo: 0 }]);
    expect(r?.status).toBe("sem_tokens");
  });
});
