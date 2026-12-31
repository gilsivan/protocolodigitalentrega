import { describe, expect, test } from "bun:test";
import { chaveMapa, montarSrcMapa } from "./mapa-src";

describe("troca de rota no mapa da operacao", () => {
  const posicao = "-23.5139,-46.7048";
  const paulista = { origem: posicao, destino: "Av. Paulista, 1000, São Paulo, SP" };
  const moema = { origem: posicao, destino: "Av. Ibirapuera, 3103, São Paulo, SP" };

  test("mesmo motorista e mesma posicao: src muda pelo destino", () => {
    expect(montarSrcMapa(paulista)).toContain("daddr=Av.%20Paulista");
    expect(montarSrcMapa(moema)).toContain("daddr=Av.%20Ibirapuera");
    expect(montarSrcMapa(paulista)).not.toBe(montarSrcMapa(moema));
  });

  test("rota sem posicao ainda: src vira pino do destino", () => {
    const semPosicao = { origem: null, destino: moema.destino };
    expect(montarSrcMapa(semPosicao)).toContain("q=Av.%20Ibirapuera");
    expect(montarSrcMapa(semPosicao)).not.toBe(montarSrcMapa(paulista));
  });

  test("chave do iframe muda ao trocar a entrega selecionada", () => {
    expect(chaveMapa("entrega-paulista", paulista)).not.toBe(chaveMapa("entrega-moema", moema));
    // Mesmo destino e posicao em duas entregas: a identidade separa.
    expect(chaveMapa("a", paulista)).not.toBe(chaveMapa("b", paulista));
    expect(chaveMapa("a", paulista)).toBe(chaveMapa("a", { ...paulista }));
  });

  test("sem ponto nenhum nao ha mapa", () => {
    expect(montarSrcMapa({})).toBeNull();
    expect(montarSrcMapa({ origem: null, destino: null, consulta: null })).toBeNull();
  });
});
