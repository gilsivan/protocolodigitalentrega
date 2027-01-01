import { describe, expect, test } from "bun:test";
import { gruposDoPapel, itensDoPapel } from "./nav-grupos";

describe("menu lateral por categoria", () => {
  test("admin ve as quatro categorias com todos os itens", () => {
    expect(gruposDoPapel("admin").map((g) => g.label)).toEqual([
      "Operação",
      "Acompanhamento",
      "Cadastros",
      "Sistema",
    ]);
    expect(itensDoPapel("admin").map((i) => i.to)).toEqual([
      "/app",
      "/app/entregas",
      "/app/relatorios",
      "/app/fechamento-km",
      "/app/lojas",
      "/app/motoristas",
      "/app/usuarios",
      "/app/notificacoes",
      "/app/configuracoes",
    ]);
  });

  test("loja nao ve Cadastros nem Sistema", () => {
    expect(gruposDoPapel("loja").map((g) => g.label)).toEqual([
      "Operação",
      "Acompanhamento",
    ]);
    expect(itensDoPapel("loja").map((i) => i.label)).toEqual([
      "Operação",
      "Entregas",
      "Nova Entrega",
      "Relatórios",
    ]);
  });

  test("motorista mantem Pendentes, Rota Ativa, Jornada de KM e Historico", () => {
    expect(itensDoPapel("motorista").map((i) => i.label)).toEqual([
      "Pendentes",
      "Rota Ativa",
      "Jornada de KM",
      "Histórico",
    ]);
  });

  test("nenhum grupo vazio e nenhuma rota repetida por papel", () => {
    for (const role of ["admin", "loja", "motorista"] as const) {
      const grupos = gruposDoPapel(role);
      expect(grupos.every((g) => g.items.length > 0)).toBe(true);
      const rotas = itensDoPapel(role).map((i) => i.to);
      expect(new Set(rotas).size).toBe(rotas.length);
    }
  });
});
