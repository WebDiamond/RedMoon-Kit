import { describe as suite, expect, it } from "vitest";
import { describe, downsample, niceMax, sumBy, ticks } from "./chart-data";
import { arcPoint } from "./GaugeChart";

suite("dati dei grafici", () => {
  it("somma per chiave rispettando l'ordine e riempiendo i buchi con zero", () => {
    const rows = [{ m: "gen", v: 10 }, { m: "mar", v: 5 }, { m: "gen", v: 2 }];
    expect(sumBy(rows, (r) => r.m, (r) => r.v, ["gen", "feb", "mar"])).toEqual([{ label: "gen", value: 12 }, { label: "feb", value: 0 }, { label: "mar", value: 5 }]);
  });
  it("asse con massimo tondo e tacche regolari", () => {
    expect([niceMax(0), niceMax(7), niceMax(1234), niceMax(0.03)]).toEqual([1, 10, 2000, 0.05]);
    expect(ticks(1234)).toEqual([0, 500, 1000, 1500, 2000]);
  });
  it("riduce le serie lunghe", () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ label: String(i), value: i }));
    expect(downsample(pts, 100).length).toBeLessThanOrEqual(100);
    expect(downsample(pts.slice(0, 10), 100)).toHaveLength(10);
  });
  it("descrizione per chi non vede il grafico", () => {
    expect(describe("Vendite", [{ label: "gen", value: 3 }, { label: "feb", value: 9 }], String)).toBe("Vendite: 2 valori, massimo 9 (feb), minimo 3 (gen).");
    expect(describe("Vendite", [], String)).toBe("Vendite: nessun dato.");
  });
  it("geometria dell'indicatore", () => {
    expect(arcPoint(0, 100, 100, 80)).toEqual([20, 100]);
    expect(arcPoint(0.5, 100, 100, 80)).toEqual([100, 20]);
    expect(arcPoint(2, 100, 100, 80)).toEqual([180, 100]); // oltre il massimo: si ferma a fine arco
  });
});
