import { describe, expect, test } from "bun:test";
import { atribuirOrdens, entregasParaRota, moverNaRota, ordenarPorRota, posicaoNaRota, proximaDaRota } from "./rota";

const base = [
  { id: "c", status: "em_rota", ordem_rota: 3, created_at: "2026-01-01" },
  { id: "a", status: "em_rota", ordem_rota: 1, created_at: "2026-01-03" },
  { id: "b", status: "pendente", ordem_rota: null, created_at: "2026-01-02" },
];

describe("rota com varias entregas", () => {
  test("ordena pela escolha do motorista e deixa sem ordem por ultimo", () => {
    expect(ordenarPorRota(base).map((e) => e.id)).toEqual(["a", "c", "b"]);
  });
  test("mover renumera sem buracos", () => {
    const movida = moverNaRota(atribuirOrdens(ordenarPorRota(base)), "c", -1);
    expect(movida.map((e) => [e.id, e.ordem_rota])).toEqual([["c", 1], ["a", 2], ["b", 3]]);
  });
  test("proxima e posicao ignoram pendentes e a atual", () => {
    expect(proximaDaRota(base, "a")?.id).toBe("c");
    expect(posicaoNaRota(base, "c")).toEqual({ parada: 2, total: 2, antes: 1 });
  });
});

describe("entregas para iniciar rota", () => {
  test("atribuidas ainda nao iniciadas aparecem como paradas", () => {
    const lista = [
      { id: "1019", status: "motorista_atribuido", ordem_rota: 1, created_at: "2027-01-01T17:20:00" },
      { id: "1020", status: "motorista_atribuido", ordem_rota: 1, created_at: "2027-01-01T17:21:00" },
      { id: "x", status: "entregue", ordem_rota: null, created_at: "2027-01-01" },
    ];
    expect(entregasParaRota(lista).map((e) => e.id)).toEqual(["1019", "1020"]);
  });
});
