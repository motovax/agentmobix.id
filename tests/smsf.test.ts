import { describe, expect, test } from "bun:test";
import { validSyariahDp, fetchSyariahSimulation, formatSyariahShareText, syariahTdpFormula, type SyariahSimulation } from "../src/lib/smsf";

const sim: SyariahSimulation = {
  unit: { id: "unit-1", plate_no: "B2063UYI" },
  otr: 245_000_000,
  dp_percent: 15,
  dp_amount: 36_750_000,
  disburse_amount: 208_250_000,
  dp_min_percent: 15,
  dp_max_percent: 70,
  source: "SMS Finance",
  calculated_at: "2026-12-14T09:00:00Z",
  tenors: [
    { tenor: 12, status: "error", error_code: "PH_REACH_MAXIMUM", error_message: "x", suggestion: { dp_amount: 44_000_000, dp_percent: 18, installment: 21_300_000, tdp: 73_252_200 } },
    { tenor: 24, status: "ok", installment: 11_813_000, tdp: 57_373_760 },
    { tenor: 48, status: "error", error_code: "LIMIT_DISBURSE_NOT_FOUND", error_message: "y" },
  ],
};

describe("simulasi syariah SMS Finance", () => {
  test("mengirim unit_id dan DP ke /kalkulator/syariah", async () => {
    const originalFetch = globalThis.fetch;
    let url = "";
    let payload: unknown;
    globalThis.fetch = (async (input, init) => {
      url = String(input);
      payload = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: sim }));
    }) as typeof fetch;
    try {
      const result = await fetchSyariahSimulation({ unitId: "unit-1", dpPercent: 20 });
      expect(url).toEndWith("/kalkulator/syariah");
      expect(payload).toEqual({ unit_id: "unit-1", dp_percent: 20 });
      expect(result.ok && result.data.tenors[1].installment).toBe(11_813_000);

      await fetchSyariahSimulation({ unitId: "unit-1", dpPercent: 18, dpAmount: 44_000_000 });
      expect(payload).toEqual({ unit_id: "unit-1", dp_amount: 44_000_000 });
      await fetchSyariahSimulation({ unitId: "unit-1", targetTdp: 50_000_000 });
      expect(payload).toEqual({ unit_id: "unit-1", target_tdp: 50_000_000 });
      expect((await fetchSyariahSimulation({ unitId: "unit-1", targetTdp: 1, dpPercent: 15 })).ok).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("error API diteruskan sebagai kode stabil tanpa angka", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error_code: "BO_NAME_MISSING", message: "bo_name SMS Finance belum dipetakan untuk unit ini." }), { status: 422 })) as typeof fetch;
    try {
      const result = await fetchSyariahSimulation({ unitId: "unit-1", dpPercent: 15 });
      expect(result).toEqual({ ok: false, errorCode: "BO_NAME_MISSING", message: "bo_name SMS Finance belum dipetakan untuk unit ini." });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("teks share tidak memakai angka tenor yang ditolak", () => {
    const text = formatSyariahShareText(sim, "Mitsubishi Xpander Cross 2023", "B2063UYI");
    expect(text).toContain("*Simulasi Kredit Syariah SMS Finance*");
    expect(text).toContain("Tenor 24 bulan: cicilan Rp 11.813.000/bulan, total bayar awal Rp 57.373.760");
    expect(text).toContain("Tenor 12 bulan: perlu DP minimal Rp 44.000.000");
    expect(text).toContain("Tenor 48 bulan: belum tersedia untuk unit ini");
    expect(text).not.toContain("staging");
  });

  test("rumus total bayar awal mengikuti skema angsuran SMS Finance", () => {
    expect(formatSyariahShareText(sim, "X", "B1")).toContain("provisi + angsuran pertama");
    const arrear = { ...sim, installment_type: "arrear" };
    expect(syariahTdpFormula(arrear)).toBe("DP + admin + asuransi + provisi");
    expect(formatSyariahShareText(arrear, "X", "B1")).not.toContain("angsuran pertama");
  });
});

test("DP syariah menerima kedua batas dan menolak nilai di luarnya", async () => {
  for (const pct of [15, 15.5, 70]) expect(validSyariahDp(pct)).toBe(true);
  for (const dpPercent of [0, 14.99, 70.01, 90]) {
    expect(await fetchSyariahSimulation({ unitId: "unit-1", dpPercent })).toMatchObject({
      ok: false, errorCode: "INVALID_INPUT",
    });
  }
});
