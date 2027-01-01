import { describe, expect, test } from "bun:test";
import { agrupar, classificarPrazo, compararMetrica, filtrarPeriodo, filtrarPeriodoAnterior, gerarCsv, resumoRelatorio, type EntregaRelatorio } from "./relatorios";

const hoje = new Date("2026-12-31T12:00:00");
function entrega(p: Partial<EntregaRelatorio>): EntregaRelatorio {
  return {
    id: "1", protocolo: "PROT-1", numero_pedido: "1", cliente_nome: "Ana; Maria", status: "entregue",
    created_at: "2026-12-31T09:00:00", entregue_at: "2026-12-31T10:00:00", data_prevista: "2026-12-31",
    tempo_conclusao_segundos: 3600, motorista_id: "m1", loja_id: "l1",
    lojas: { nome_fantasia: "Loja A" }, motoristas: { nome: "João" }, ...p,
  };
}

describe("relatorios", () => {
  test("classifica prazo e atraso em aberto", () => {
    expect(classificarPrazo(entrega({}), hoje)).toBe("no-prazo");
    expect(classificarPrazo(entrega({ entregue_at: "2027-01-01T09:00:00" }), hoje)).toBe("atrasada");
    expect(classificarPrazo(entrega({ status: "em_rota", entregue_at: null, data_prevista: "2026-12-30" }), hoje)).toBe("atrasada");
    expect(classificarPrazo(entrega({ data_prevista: null }), hoje)).toBe("sem-prazo");
  });
  test("periodo, resumo e agrupamento", () => {
    const lista = [entrega({}), entrega({ id: "2", created_at: "2026-12-01T09:00:00", status: "confirmada" })];
    expect(filtrarPeriodo(lista, "7d", hoje)).toHaveLength(1);
    const r = resumoRelatorio(lista, 2, hoje);
    expect(r.entregues).toBe(2);
    expect(r.taxaConfirmacao).toBe(50);
    expect(r.ocorrencias).toBe(2);
    expect(agrupar(lista, "motorista", hoje)[0]).toMatchObject({ nome: "João", total: 2, entregues: 2 });
  });
  test("periodo anterior e comparacao", () => {
    const lista = [
      entrega({ id: "atual", created_at: "2026-12-31T09:00:00" }),
      entrega({ id: "anterior", created_at: "2026-12-30T09:00:00" }),
      entrega({ id: "fora", created_at: "2026-12-20T09:00:00" }),
    ];
    expect(filtrarPeriodoAnterior(lista, "hoje", hoje)?.map((e) => e.id)).toEqual(["anterior"]);
    expect(compararMetrica(12, 10)?.rotulo).toContain("+2 (+20%)");
    expect(compararMetrica(2, 0)?.percentual).toBeNull();
  });
  test("csv abre no Excel e protege ponto e virgula", () => {
    const csv = gerarCsv([entrega({})], hoje);
    expect(csv.startsWith("\uFEFFProtocolo;Pedido")).toBe(true);
    expect(csv).toContain('"Ana; Maria"');
  });
});
