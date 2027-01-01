import { describe, expect, test as it } from "bun:test";
import {
  mascaraCep,
  mascaraDocumento,
  mascaraMoeda,
  mascaraTelefone,
  validarFormularioEntrega,
} from "./formulario-entrega";

describe("máscaras da Nova Entrega", () => {
  it("formata telefone, documento, CEP e moeda", () => {
    expect(mascaraTelefone("11999998888")).toBe("(11) 99999-8888");
    expect(mascaraDocumento("12345678901")).toBe("123.456.789-01");
    expect(mascaraDocumento("12345678000190")).toBe("12.345.678/0001-90");
    expect(mascaraCep("01310100")).toBe("01310-100");
    expect(mascaraMoeda("123456")).toBe("1.234,56");
  });
});

describe("validação da Nova Entrega", () => {
  it("aponta erros por campo", () => {
    const erros = validarFormularioEntrega({
      numero_pedido: "12A",
      cliente_nome: "",
      cliente_documento: "123",
      cliente_telefone: "9999",
      cliente_email: "sem-arroba",
      endereco: "",
      cep: "123",
      estado: "SPO",
      quantidade: "0",
      valor: "",
      data_prevista: "2026-12-31",
    }, new Date(2027, 0, 1));
    expect(Object.keys(erros).sort()).toEqual([
      "cep",
      "cliente_documento",
      "cliente_email",
      "cliente_nome",
      "cliente_telefone",
      "data_prevista",
      "endereco",
      "estado",
      "numero_pedido",
      "quantidade",
    ]);
  });
});
