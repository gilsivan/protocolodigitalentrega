import { describe, expect, it } from "bun:test";
import { filtrarRotas, normalizarTexto, rotaCombinaBusca } from "./mapa-seletor";

const rotas = [
  {
    cliente_nome: "TESTE Endereco Diferente",
    numero_pedido: 3112027,
    protocolo: "PROT-20261231-100018",
    endereco: "Av. Paulista, 1000",
    cidade: "São Paulo",
    estado: "SP",
    lojas: { nome_fantasia: "TESTE PDE Loja" },
    motoristas: { nome: "João Motorista" },
  },
  {
    cliente_nome: "TESTE Segunda Rota",
    numero_pedido: 1016,
    protocolo: "PROT-20261231-100021",
    endereco: "Av. Ibirapuera, 3103",
    cidade: "São Paulo",
    estado: "SP",
    lojas: { nome_fantasia: "Outra Loja" },
    motoristas: { nome: "Maria Entregas" },
  },
];

describe("normalizarTexto", () => {
  it("remove acento e caixa", () => {
    expect(normalizarTexto("  São João ")).toBe("sao joao");
  });
});

describe("filtrarRotas", () => {
  it("busca vazia devolve todas", () => {
    expect(filtrarRotas(rotas, "  ")).toHaveLength(2);
  });

  it("acha por motorista sem acento", () => {
    expect(filtrarRotas(rotas, "joao")).toEqual([rotas[0]]);
  });

  it("acha por pedido, protocolo e destino", () => {
    expect(filtrarRotas(rotas, "1016")).toEqual([rotas[1]]);
    expect(filtrarRotas(rotas, "100018")).toEqual([rotas[0]]);
    expect(filtrarRotas(rotas, "ibirapuera")).toEqual([rotas[1]]);
  });

  it("acha por loja e cliente", () => {
    expect(filtrarRotas(rotas, "outra loja")).toEqual([rotas[1]]);
    expect(filtrarRotas(rotas, "segunda")).toEqual([rotas[1]]);
  });

  it("várias palavras precisam todas combinar", () => {
    expect(rotaCombinaBusca(rotas[0], "paulista joao")).toBe(true);
    expect(rotaCombinaBusca(rotas[0], "paulista maria")).toBe(false);
  });

  it("sem combinação devolve vazio", () => {
    expect(filtrarRotas(rotas, "curitiba")).toEqual([]);
  });
});
