import { describe, expect, test } from "bun:test";
import { mesclarFila, ordenarFila, type OperacaoOffline } from "./fila-offline";
const item=(id:string,criadoEm:string):OperacaoOffline=>({id,tipo:"ocorrencia",criadoEm,entregaId:"e",motivo:id});
describe("fila offline",()=>{
 test("ordena por criação",()=>expect(ordenarFila([item("b","2027-01-02"),item("a","2027-01-01")]).map(i=>i.id)).toEqual(["a","b"]));
 test("deduplica pelo id",()=>expect(mesclarFila([item("a","2027-01-01")],item("a","2027-01-02"))).toHaveLength(1));
});
