import { describe, expect, test as it } from "bun:test";
import {
  chaveDiaSaoPaulo,
  contarAbertasAnteriores,
  entregasDeHojeMotorista,
  instanteRelevanteHoje,
  limitesDiaSaoPaulo,
} from "./entregas-hoje";

const agora = new Date("2027-01-01T20:41:00.000Z"); // 17:41 em São Paulo

describe("dia de São Paulo", () => {
  it("vira o dia à meia-noite de São Paulo, não à meia-noite UTC", () => {
    expect(chaveDiaSaoPaulo("2027-01-02T02:59:59.000Z")).toBe("2027-01-01");
    expect(chaveDiaSaoPaulo("2027-01-02T03:00:00.000Z")).toBe("2027-01-02");
    expect(chaveDiaSaoPaulo("2027-01-01T02:59:59.000Z")).toBe("2026-12-31");
    expect(chaveDiaSaoPaulo("2027-01-01T03:00:00.000Z")).toBe("2027-01-01");
  });

  it("gera limites UTC do dia civil de São Paulo", () => {
    const { inicio, fim } = limitesDiaSaoPaulo(agora);
    expect(inicio.toISOString()).toBe("2027-01-01T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2027-01-02T03:00:00.000Z");
  });
});

describe("entregas de hoje do motorista", () => {
  it("mantém criada hoje e concluída hoje, mesmo se criada ontem", () => {
    const lista = [
      { id: "criada-hoje", status: "motorista_atribuido", created_at: "2027-01-01T15:00:00.000Z" },
      {
        id: "concluida-hoje",
        status: "entregue",
        created_at: "2026-12-31T15:00:00.000Z",
        entregue_at: "2027-01-01T18:00:00.000Z",
      },
      {
        id: "confirmada-hoje",
        status: "confirmada",
        created_at: "2026-12-30T15:00:00.000Z",
        entregue_at: "2026-12-31T18:00:00.000Z",
        confirmado_at: "2027-01-01T19:00:00.000Z",
      },
    ];

    expect(entregasDeHojeMotorista(lista, agora).map((e) => e.id)).toEqual([
      "criada-hoje",
      "concluida-hoje",
      "confirmada-hoje",
    ]);
    expect(instanteRelevanteHoje(lista[1], agora)).toBe("2027-01-01T18:00:00.000Z");
  });

  it("prioriza não concluída e, no mesmo status, o movimento mais recente", () => {
    const lista = [
      { id: "criada-antes", status: "motorista_atribuido", ordem_rota: 1, created_at: "2027-01-01T14:00:00.000Z" },
      { id: "criada-depois", status: "motorista_atribuido", ordem_rota: 2, created_at: "2027-01-01T16:00:00.000Z" },
      {
        id: "concluida-agora",
        status: "entregue",
        ordem_rota: 3,
        created_at: "2027-01-01T13:00:00.000Z",
        entregue_at: "2027-01-01T19:30:00.000Z",
      },
    ];
    expect(entregasDeHojeMotorista(lista, agora).map((e) => e.id)).toEqual([
      "criada-depois",
      "criada-antes",
      "concluida-agora",
    ]);
  });

  it("ordena todos os status e usa horário decrescente dentro de cada um", () => {
    const em = (hora: number) => `2027-01-01T${String(hora).padStart(2, "0")}:00:00.000Z`;
    const lista = [
      // Horários propositalmente mais novos nos status de menor prioridade:
      // status manda primeiro; horário só desempata dentro do mesmo status.
      { id: "cancelada-nova", status: "cancelada", created_at: em(20) },
      { id: "pendente-antiga", status: "pendente", created_at: em(10) },
      { id: "confirmada-nova", status: "confirmada", created_at: em(9), entregue_at: em(18), confirmado_at: em(19) },
      { id: "em-rota-antiga", status: "em_rota", created_at: em(8) },
      { id: "contestada-nova", status: "contestada", created_at: em(9), entregue_at: em(18), contestado_at: em(20) },
      { id: "atribuida-antiga", status: "motorista_atribuido", created_at: em(11) },
      { id: "entregue-nova", status: "entregue", created_at: em(9), entregue_at: em(20) },
      { id: "preparacao-antiga", status: "em_preparacao", created_at: em(12) },
      { id: "cancelada-antiga", status: "cancelada", created_at: em(19) },
      { id: "pendente-nova", status: "pendente", created_at: em(13) },
      { id: "confirmada-antiga", status: "confirmada", created_at: em(8), entregue_at: em(17), confirmado_at: em(18) },
      { id: "em-rota-nova", status: "em_rota", created_at: em(14) },
      { id: "contestada-antiga", status: "contestada", created_at: em(8), entregue_at: em(17), contestado_at: em(19) },
      { id: "atribuida-nova", status: "motorista_atribuido", created_at: em(15) },
      { id: "entregue-antiga", status: "entregue", created_at: em(8), entregue_at: em(19) },
      { id: "preparacao-nova", status: "em_preparacao", created_at: em(16) },
    ];

    expect(entregasDeHojeMotorista(lista, agora).map((e) => e.id)).toEqual([
      "em-rota-nova",
      "em-rota-antiga",
      "atribuida-nova",
      "atribuida-antiga",
      "preparacao-nova",
      "preparacao-antiga",
      "pendente-nova",
      "pendente-antiga",
      "entregue-nova",
      "entregue-antiga",
      "confirmada-nova",
      "confirmada-antiga",
      "contestada-nova",
      "contestada-antiga",
      "cancelada-nova",
      "cancelada-antiga",
    ]);
  });

  it("manda concluída ontem para o histórico e não usa GPS/update para voltar", () => {
    const lista = [
      {
        id: "ontem",
        status: "entregue",
        created_at: "2026-12-31T15:00:00.000Z",
        entregue_at: "2027-01-01T02:30:00.000Z", // 31/12 23:30 em São Paulo
      },
      {
        id: "aberta-antiga",
        status: "em_rota",
        created_at: "2026-12-31T15:00:00.000Z",
      },
    ];

    expect(entregasDeHojeMotorista(lista, agora)).toEqual([]);
    expect(contarAbertasAnteriores(lista, agora)).toBe(1);
  });

  it("não mistura amanhã nem datas inválidas", () => {
    const lista = [
      { id: "amanha", status: "pendente", created_at: "2027-01-02T03:00:00.000Z" },
      { id: "invalida", status: "pendente", created_at: "não é data" },
    ];
    expect(entregasDeHojeMotorista(lista, agora)).toEqual([]);
    expect(contarAbertasAnteriores(lista, agora)).toBe(0);
  });
});
