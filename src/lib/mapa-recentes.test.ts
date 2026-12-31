import { describe, expect, test as it } from "bun:test";
import { ordenarRecentesOperacao, selecionarRotaMapa } from "./mapa-recentes";

const entregas = [
  { id: "entregue-1", status: "entregue" },
  { id: "rota-1", status: "em_rota" },
  { id: "pendente-1", status: "pendente" },
  { id: "rota-2", status: "em_rota" },
  { id: "entregue-2", status: "confirmada" },
];

describe("ordenarRecentesOperacao", () => {
  it("põe em rota primeiro e preserva a ordem dentro de cada grupo", () => {
    expect(ordenarRecentesOperacao(entregas).map((e) => e.id)).toEqual([
      "rota-1",
      "rota-2",
      "entregue-1",
      "pendente-1",
      "entregue-2",
    ]);
  });

  it("não altera a lista original", () => {
    const copia = [...entregas];
    ordenarRecentesOperacao(entregas);
    expect(entregas).toEqual(copia);
  });
});

describe("selecionarRotaMapa", () => {
  it("sem escolha, mostra a primeira em rota", () => {
    expect(selecionarRotaMapa(entregas, null)?.id).toBe("rota-1");
  });

  it("mantém a rota escolhida nas recentes", () => {
    expect(selecionarRotaMapa(entregas, "rota-2")?.id).toBe("rota-2");
  });

  it("escolhida saiu de rota, cai para a próxima em rota", () => {
    const semRota2 = entregas.map((e) => (e.id === "rota-2" ? { ...e, status: "entregue" } : e));
    expect(selecionarRotaMapa(semRota2, "rota-2")?.id).toBe("rota-1");
  });

  it("sem rota ativa, não seleciona nada", () => {
    expect(selecionarRotaMapa([{ id: "a", status: "entregue" }], "a")).toBeNull();
  });
});
