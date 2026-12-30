import { formatRupiah } from "./format";

const API_BASE = import.meta.env.VITE_MOBIX_API_BASE || "https://mobix.motovax.com";
const API_KEY = import.meta.env.VITE_MOBIX_API_KEY || "";

export interface SyariahSuggestion {
  dp_amount: number;
  dp_percent: number;
  installment: number;
  tdp: number;
}

export interface SyariahTenor {
  dp_amount?: number;
  dp_percent?: number;
  tenor: number;
  status: "ok" | "error";
  installment?: number;
  tdp?: number;
  admin_fee?: number;
  insurance_fee?: number;
  provision_fee?: number;
  error_code?: string;
  error_message?: string;
  suggestion?: SyariahSuggestion;
}

export interface SyariahSimulation {
  target_tdp?: number;
  unit: { id?: string; plate_no?: string; label?: string; year?: number };
  otr: number;
  dp_percent: number;
  dp_amount: number;
  disburse_amount: number;
  dp_min_percent: number;
  dp_max_percent: number;
  /** "tlo" | "allrisk" */
  insurance_type?: string;
  /** "advance" (ADDM, TDP includes the first installment) | "arrear" (ADDB) */
  installment_type?: string;
  tenors: SyariahTenor[];
  source: string;
  calculated_at: string;
}

/** Outcome of POST /kalkulator/syariah: a simulation or a stable error code. */
export type SyariahResponse =
  | { ok: true; data: SyariahSimulation }
  | { ok: false; errorCode: string; message: string };

export const MIN_DP_PERCENT = 15;
export const MAX_DP_PERCENT = 70;

export function validSyariahDp(percent: number) {
  return percent >= MIN_DP_PERCENT && percent <= MAX_DP_PERCENT;
}

export interface SyariahParams {
  unitId: string;
  targetTdp?: number;
  installmentType?: "advance" | "arrear";
  dpPercent?: number;
  dpAmount?: number;
}

/** Syariah simulation from SMS Finance via the Mobix API; OTR is always the unit's cash price. */
export async function fetchSyariahSimulation(
  params: SyariahParams,
  signal?: AbortSignal,
): Promise<SyariahResponse> {
  if (params.targetTdp !== undefined && (!Number.isSafeInteger(params.targetTdp) || params.targetTdp <= 0 || params.dpAmount !== undefined || params.dpPercent !== undefined)) {
    return { ok: false, errorCode: "INVALID_INPUT", message: "Isi target TDP dalam Rupiah tanpa DP." };
  }
  if (params.dpPercent !== undefined && !validSyariahDp(params.dpPercent)) {
    return { ok: false, errorCode: "INVALID_INPUT", message: "DP harus 15%–70% dari harga cash." };
  }
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  const body: Record<string, unknown> = { unit_id: params.unitId };
  if (params.installmentType) body.installment_type = params.installmentType;
  if (params.targetTdp) body.target_tdp = params.targetTdp;
  else if (params.dpAmount && params.dpAmount > 0) body.dp_amount = Math.round(params.dpAmount);
  else if (params.dpPercent && params.dpPercent > 0) body.dp_percent = params.dpPercent;
  try {
    const response = await fetch(`${API_BASE}/kalkulator/syariah`, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        errorCode: typeof json?.error_code === "string" ? json.error_code : "UPSTREAM_ERROR",
        message: typeof json?.message === "string" && json.message ? json.message : "Simulasi syariah belum tersedia.",
      };
    }
    const data = json?.data as SyariahSimulation | undefined;
    if (!data || !Array.isArray(data.tenors) || !Number.isFinite(data.otr) || data.otr <= 0) {
      return { ok: false, errorCode: "UPSTREAM_ERROR", message: "Respons simulasi syariah tidak valid." };
    }
    return { ok: true, data };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    return { ok: false, errorCode: "UPSTREAM_ERROR", message: "Simulasi syariah belum dapat dihubungi." };
  }
}

/** TDP breakdown per SMSF installment scheme. */
export function syariahTdpFormula(sim: Pick<SyariahSimulation, "installment_type">): string {
  return sim.installment_type === "arrear"
    ? "DP + admin + asuransi + provisi"
    : "DP + admin + asuransi + provisi + angsuran pertama";
}

/** Shareable text; rejected tenors never carry installment numbers for the requested DP. */
export function formatSyariahShareText(sim: SyariahSimulation, unitName: string, plate: string): string {
  const pct = `${(Math.round(sim.dp_percent * 100) / 100).toLocaleString("id-ID")}%`;
  const lines = [
    "*Simulasi Kredit Syariah SMS Finance*",
    plate ? `${unitName} (${plate})` : unitName,
    `Harga: ${formatRupiah(sim.otr)}`,
    sim.target_tdp ? `Target TDP: ${formatRupiah(sim.target_tdp)}` : `DP ${pct}: ${formatRupiah(sim.dp_amount)}`,
    "",
  ];
  for (const t of sim.tenors) {
    if (t.status === "ok" && t.installment && t.tdp) {
      lines.push(`Tenor ${t.tenor} bulan: ${sim.target_tdp && t.dp_amount ? `DP ${formatRupiah(t.dp_amount)}, ` : ""}cicilan ${formatRupiah(t.installment)}/bulan, total bayar awal ${formatRupiah(t.tdp)}`);
    } else if (t.suggestion) {
      lines.push(
        `Tenor ${t.tenor} bulan: perlu DP minimal ${formatRupiah(t.suggestion.dp_amount)} → cicilan ${formatRupiah(t.suggestion.installment)}/bulan, total bayar awal ${formatRupiah(t.suggestion.tdp)}`,
      );
    } else {
      lines.push(`Tenor ${t.tenor} bulan: belum tersedia untuk unit ini`);
    }
  }
  lines.push("", `_Total bayar awal = ${syariahTdpFormula(sim)}. Simulasi belum termasuk persetujuan pembiayaan._`);
  return lines.join("\n");
}
