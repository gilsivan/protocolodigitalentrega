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
