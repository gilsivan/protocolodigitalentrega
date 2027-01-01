import { describe, expect, test as it } from "bun:test";
import { listarExcecoes, motivosDeExcecao, resumoOperacao } from "./operacao-excecoes";

const agora = new Date(2026, 11, 31, 12, 0, 0);

describe("exceções da operação", () => {
  it("prioriza contestada, atrasada, sem motorista e GPS antigo", () => {
    const entregas = [
      { id: "gps", status: "em_rota", motorista_id: "m1", gps_atualizado_em: new Date(agora.getTime() - 11 * 60_000).toISOString() },
      { id: "sem", status: "pendente", motorista_id: null },
      { id: "atrasada", status: "motorista_atribuido", motorista_id: "m1", data_prevista: "2026-12-30" },
      { id: "contestada", status: "contestada", motorista_id: "m1" },
    ];

    expect(listarExcecoes(entregas, agora).map((e) => e.entrega.id)).toEqual([
      "contestada",
      "atrasada",
      "sem",
      "gps",
    ]);
  });

  it("não marca data prevista de hoje como atrasada", () => {
    expect(motivosDeExcecao({
      id: "hoje",
      status: "pendente",
      motorista_id: "m1",
      data_prevista: "2026-12-31",
    }, agora)).toEqual([]);
  });

  it("resume só os indicadores da primeira leitura", () => {
    const resumo = resumoOperacao([
      { id: "rota", status: "em_rota", motorista_id: "m1", gps_atualizado_em: agora.toISOString() },
      { id: "espera", status: "pendente", motorista_id: "m1" },
      { id: "entregue", status: "confirmada", motorista_id: "m1", entregue_at: agora.toISOString() },
      { id: "ontem", status: "entregue", motorista_id: "m1", entregue_at: new Date(2026, 11, 30, 12).toISOString() },
    ], agora);

    expect(resumo.emRota).toBe(1);
    expect(resumo.aguardandoSaida).toBe(1);
    expect(resumo.entreguesHoje).toBe(1);
    expect(resumo.excecoes).toEqual([]);
  });
});
