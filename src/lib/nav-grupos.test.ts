import { describe, expect, test } from "bun:test";
import { gruposDoPapel, gruposMobileMais, itensDoPapel, itensMobilePrincipais } from "./nav-grupos";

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

  test("barra inferior do celular tem tres destinos por papel", () => {
    expect(itensMobilePrincipais("motorista").map((i) => i.label)).toEqual(["Entregas", "Rota", "Jornada KM"]);
    expect(itensMobilePrincipais("loja").map((i) => i.to)).toEqual(["/app", "/app/entregas", "/app/relatorios"]);
    expect(itensMobilePrincipais("admin").map((i) => i.to)).toEqual(["/app", "/app/entregas", "/app/notificacoes"]);
  });

  test("folha Mais guarda o restante sem repetir a barra", () => {
    for (const role of ["admin", "loja", "motorista"] as const) {
      const principais = itensMobilePrincipais(role).map((i) => i.to);
      const mais = gruposMobileMais(role).flatMap((g) => g.items.map((i) => i.to));
      expect(mais.some((to) => principais.includes(to))).toBe(false);
      expect([...principais, ...mais].sort()).toEqual(itensDoPapel(role).map((i) => i.to).sort());
    }
    expect(gruposMobileMais("motorista").flatMap((g) => g.items.map((i) => i.label))).toEqual(["Histórico"]);
    expect(gruposMobileMais("loja").flatMap((g) => g.items.map((i) => i.label))).toEqual(["Nova Entrega"]);
  });
});
