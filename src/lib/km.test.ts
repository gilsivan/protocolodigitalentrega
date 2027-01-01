import { describe, expect, test } from "bun:test";
import {
  acaoPendenteJornadaKm,
  agruparFechamentoKm,
  divergenciaKm,
  estimarKmGps,
  farolKm,
  gerarCsvFechamentoKm,
  haversineKm,
  inicioHistoricoKm,
  KM_HISTORICO_MOTORISTA_SELECT,
  KM_JORNADA_MOTORISTA_SELECT,
  rotuloStatusJornadaKm,
  parseKm,
  validarFechamentoKm,
  type JornadaKm,
} from "./km";

const jornada = (extra: Partial<JornadaKm> = {}): JornadaKm => ({
  id: "1", motorista_id: "m1", data: "2027-01-01", km_inicial: 100, km_final: 220,
  foto_inicial_url: null, foto_final_url: null, km_declarado: 120,
  km_gps_estimado: 100, divergencia_km: 20, divergencia_pct: 20,
  valor_por_km_aplicado: 0.5, valor_total: 60, status: "pendente",
  observacao: null, abertura_at: "2027-01-01T11:00:00Z",
  fechamento_at: "2027-01-01T21:00:00Z", created_at: "", updated_at: "",
  motoristas: { nome: "Ana" }, ...extra,
});

describe("KM", () => {
  test("faixa de Pendentes só com ação pendente", () => {
    expect(acaoPendenteJornadaKm(null, "2027-01-02")).toBe("abrir-hoje");
    expect(acaoPendenteJornadaKm(jornada({ data: "2027-01-01", status: "aberto" }), "2027-01-02")).toBe("fechar-anterior");
    expect(acaoPendenteJornadaKm(jornada({ data: "2027-01-02", status: "aberto" }), "2027-01-02")).toBeNull();
    expect(acaoPendenteJornadaKm(jornada({ data: "2027-01-02", status: "pendente" }), "2027-01-02")).toBeNull();
    expect(acaoPendenteJornadaKm(jornada({ data: "2027-01-02", status: "pago" }), "2027-01-02")).toBeNull();
  });

  test("histórico do motorista cobre 30 dias e não busca valores", () => {
    expect(inicioHistoricoKm("2027-01-01")).toBe("2026-12-03");
    expect(inicioHistoricoKm("2027-03-01")).toBe("2027-01-31");
    expect(KM_HISTORICO_MOTORISTA_SELECT).not.toContain("valor");
    expect(KM_JORNADA_MOTORISTA_SELECT).not.toContain("valor");
    expect(rotuloStatusJornadaKm("aberto")).toBe("Aberto");
    expect(rotuloStatusJornadaKm("pendente")).toBe("Pendente");
    expect(rotuloStatusJornadaKm("aprovado")).toBe("Aprovado");
    expect(rotuloStatusJornadaKm("pago")).toBe("Pago");
  });

  test("haversine São Paulo a Campinas aproxima 83 km", () => {
    expect(haversineKm({ lat: -23.5505, lng: -46.6333 }, { lat: -22.9099, lng: -47.0626 })).toBeGreaterThan(80);
    expect(haversineKm({ lat: -23.5505, lng: -46.6333 }, { lat: -22.9099, lng: -47.0626 })).toBeLessThan(86);
  });

  test("GPS ignora salto irreal e ruído parado", () => {
    const km = estimarKmGps([
      { lat: -23.55, lng: -46.63, registrado_at: "2027-01-01T12:00:00Z" },
      { lat: -23.54999, lng: -46.62999, registrado_at: "2027-01-01T12:00:12Z" },
      { lat: -23.54, lng: -46.62, registrado_at: "2027-01-01T12:10:00Z" },
      { lat: -22.9, lng: -47.06, registrado_at: "2027-01-01T12:10:12Z" },
    ]);
    expect(km).not.toBeNull();
    expect(km!).toBeGreaterThan(1);
    expect(km!).toBeLessThan(3);
  });

  test("sem pontos suficientes retorna null, nunca zero", () => {
    expect(estimarKmGps([])).toBeNull();
    expect(estimarKmGps([{ lat: 0, lng: 0, registrado_at: "2027-01-01T12:00:00Z" }])).toBeNull();
  });

  test("divergência e farol", () => {
    expect(divergenciaKm(115, 100)).toEqual({ km: 15, pct: 15 });
    expect(farolKm(jornada({ divergencia_pct: 15 }))).toBe("verde");
    expect(farolKm(jornada({ divergencia_pct: 15.1 }))).toBe("amarelo");
    expect(farolKm(jornada({ divergencia_pct: 30.1 }))).toBe("vermelho");
    expect(farolKm(jornada({ km_gps_estimado: null, divergencia_pct: null }))).toBe("sem-gps");
  });

  test("validação de hodômetro e parse brasileiro", () => {
    expect(parseKm("123.456,7")).toBe(123456.7);
    expect(validarFechamentoKm(200, 199).ok).toBe(false);
    expect(validarFechamentoKm(100, 800).absurdo).toBe(true);
    expect(validarFechamentoKm(100, 220)).toMatchObject({ ok: true, declarado: 120 });
  });

  test("agrupa sem inventar GPS e CSV tem BOM e ponto e vírgula", () => {
    const grupos = agruparFechamentoKm([jornada(), jornada({ id: "2", data: "2027-01-02", km_gps_estimado: null })]);
    expect(grupos[0].dias).toBe(2);
    expect(grupos[0].semGps).toBe(1);
    expect(grupos[0].farol).toBe("sem-gps");
    const csv = gerarCsvFechamentoKm([jornada({ km_gps_estimado: null })]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("Motorista;Data;Status");
    expect(csv).toContain("Sem dados de GPS");
  });
});
