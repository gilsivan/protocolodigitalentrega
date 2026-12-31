import { describe, expect, test } from "bun:test";
import { deveCachear } from "./pwa";

describe("cache do app instalavel", () => {
  test("guarda so arquivo estatico da mesma origem", () => {
    expect(deveCachear("/icon-192.png", "https://pde.exemplo")).toBe(true);
    expect(deveCachear("/app/entregas", "https://pde.exemplo")).toBe(false);
    expect(deveCachear("/protocolo/abc", "https://pde.exemplo")).toBe(false);
    expect(deveCachear("https://outro.exemplo/icon.png", "https://pde.exemplo")).toBe(false);
    expect(deveCachear("/icon-192.png", "https://pde.exemplo", "POST")).toBe(false);
  });
});
