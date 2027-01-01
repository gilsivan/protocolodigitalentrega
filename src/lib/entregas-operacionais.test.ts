import { describe, expect, test as it } from "bun:test";
import {
  frescorGps,
  idadeEntrega,
  normalizarBuscaEntregas,
  prazoEntrega,
  termoBuscaServidor,
} from "./entregas-operacionais";

describe("busca de entregas na URL", () => {
  it("mantém filtros válidos e descarta valores inválidos", () => {
    expect(normalizarBuscaEntregas({
      q: "  Paulista ",
      status: "em_rota",
      periodo: "7d",
      ordem: "prazo",
      pagina: "3",
      entrega: "abc",
    })).toEqual({
      q: "Paulista",
      loja: undefined,
      motorista: undefined,
      status: "em_rota",
      periodo: "7d",
      ordem: "prazo",
      pagina: 3,
      entrega: "abc",
    });
    expect(normalizarBuscaEntregas({ periodo: "ano", ordem: "x", pagina: "-2" }).pagina).toBeUndefined();
  });

  it("limpa caracteres que quebram o filtro do servidor", () => {
    expect(termoBuscaServidor("Maria, (centro) 100%")).toBe("Maria centro 100");
  });
});

describe("idade, prazo e GPS", () => {
  const agora = new Date(2027, 0, 1, 12, 0, 0);

  it("mostra idade curta", () => {
    expect(idadeEntrega(new Date(agora.getTime() - 2 * 60 * 60_000).toISOString(), agora.getTime())).toBe("há 2 h");
  });

  it("marca atraso somente em entrega aberta", () => {
    expect(prazoEntrega({ status: "pendente", data_prevista: "2026-12-30" }, agora).atrasada).toBe(true);
    expect(prazoEntrega({ status: "confirmada", data_prevista: "2026-12-30" }, agora).atrasada).toBe(false);
  });

  it("marca GPS antigo depois de dez minutos", () => {
    expect(frescorGps({
      status: "em_rota",
      gps_atualizado_em: new Date(agora.getTime() - 11 * 60_000).toISOString(),
    }, agora.getTime()).estado).toBe("antigo");
  });
});
