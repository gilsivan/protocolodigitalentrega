import { describe, expect, test } from "bun:test";
import { codigoProva, formatarCodigoProva, normalizarCodigoProva, textoCanonicoProva, type DadosProva } from "./prova";

const entrega: DadosProva = {
  protocolo: "PROT-1", numero_pedido: "10", loja_id: "loja", motorista_id: "mot",
  cliente_nome: "Ana", endereco: "Rua A, 1", cidade: "São Paulo", estado: "SP", cep: "01000-000",
  produtos: "Caixa", quantidade: 1, chave_nfe: null, entregue_at: "2026-12-31T15:00:00.000Z",
  recebedor_nome: "Ana", recebedor_documento: null, lat_entrega: -23.5, lng_entrega: -46.6,
  assinatura_url: null, foto_recebedor_url: null, foto_fachada_url: null,
};

describe("prova fechada", () => {
  test("codigo estavel e muda se o recebedor mudar", async () => {
    const a = await codigoProva(entrega, [{ tipo: "assinatura", url: "data:x" }]);
    const b = await codigoProva(entrega, [{ tipo: "assinatura", url: "data:x" }]);
    const c = await codigoProva({ ...entrega, recebedor_nome: "Outra" }, [{ tipo: "assinatura", url: "data:x" }]);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){4}$/);
  });
  test("ordem das evidencias nao muda o texto canonico", () => {
    const ev = [{ tipo: "foto", url: "f" }, { tipo: "assinatura", url: "a" }];
    expect(textoCanonicoProva(entrega, ev)).toBe(textoCanonicoProva(entrega, [...ev].reverse()));
  });
  test("formata e normaliza codigo digitado", () => {
    expect(formatarCodigoProva("abcdef0123456789abcdef")).toBe("ABCD-EF01-2345-6789-ABCD");
    expect(normalizarCodigoProva("ABCD-EF01")).toBe("abcdef01");
  });
});
