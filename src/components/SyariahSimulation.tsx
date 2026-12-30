import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductDetail } from "../lib/mobix";
import { titleCase } from "../lib/mobix";
import { formatRupiah } from "../lib/format";
import { buildJasmineWhatsAppHref } from "../lib/jasmine";
import { copyTextToClipboard } from "../lib/shareActions";
import { MAX_DP_PERCENT, MIN_DP_PERCENT, validSyariahDp, fetchSyariahSimulation, formatSyariahShareText, type SyariahResponse, type SyariahSuggestion, syariahTdpFormula } from "../lib/smsf";

const DEFAULT_DP_PERCENT = MIN_DP_PERCENT;

function percentLabel(value: number) {
  return `${(Math.round(value * 100) / 100).toLocaleString("id-ID")}%`;
}

/** Syariah tab: SMS Finance simulation for every tenor (12/24/36/48). */
export function SyariahSimulation({ unit, price }: { unit: ProductDetail; price: number }) {
  const [dpPercentInput, setDpPercentInput] = useState(String(DEFAULT_DP_PERCENT));
  const [dpAmountOverride, setDpAmountOverride] = useState<number | null>(null);
  const [mode, setMode] = useState<"DP %" | "DP Rp" | "Target TDP">("DP %");
  const [scheme, setScheme] = useState<"advance" | "arrear" | undefined>();
  const [nominal, setNominal] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<SyariahResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(
    async (dpPercent: number, dpAmount: number | null, targetTdp?: number, installmentType?: "advance" | "arrear") => {
      if (!unit.id) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const result = await fetchSyariahSimulation(
          { unitId: unit.id, installmentType, ...(targetTdp ? { targetTdp } : { dpPercent, dpAmount: dpAmount ?? undefined }) },
          controller.signal,
        );
        if (!controller.signal.aborted) setResponse(result);
      } catch {
        // Aborted by a newer request.
      } finally {
        if (abortRef.current === controller) setLoading(false);
      }
    },
    [unit.id],
  );

  // One request when the tab opens (user action); later runs only on "Hitung".
  useEffect(() => {
    void run(DEFAULT_DP_PERCENT, null);
    return () => abortRef.current?.abort();
  }, [run]);

  const sim = response?.ok ? response.data : null;
  // SMS Finance always uses the unit's inventory cash price (not a builder price).
  const basePrice = sim?.otr ?? price;
  const dpPercent = Number(dpPercentInput);
  const amount = Number(nominal);
  const dpValid = mode === "Target TDP" ? Number.isSafeInteger(amount) && amount > 0
    : mode === "DP Rp" ? validSyariahDp(amount * 100 / basePrice)
    : /^\d+(?:\.\d+)?$/.test(dpPercentInput) && validSyariahDp(dpPercent);
  const dpPreview = dpAmountOverride ?? Math.round((basePrice * dpPercent) / 100);

  function editDP(input: string) {
    abortRef.current?.abort();
    setResponse(null);
    setDpPercentInput(input.replace(",", "."));
    setDpAmountOverride(null);
  }

  function handleHitung() {
    if (!dpValid) return;
    if (mode === "Target TDP") return void run(0, null, amount, scheme);
    if (mode === "DP Rp") return void run(amount * 100 / basePrice, amount, undefined, scheme);
    setDpPercentInput(String(dpPercent));
    void run(dpPercent, dpAmountOverride, undefined, scheme);
  }

  function applySuggestion(s: SyariahSuggestion) {
    setMode("DP %");
    setDpAmountOverride(s.dp_amount);
    setDpPercentInput(String(s.dp_percent));
    void run(s.dp_percent, s.dp_amount, undefined, scheme);
  }

  async function handleCopy() {
    if (!sim) return;
    const ok = await copyTextToClipboard(formatSyariahShareText(sim, unit.nama, unit.plate_no));
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  }

  const jasmineHref = buildJasmineWhatsAppHref(
    `Halo Jasmine, saya mau menanyakan pembiayaan syariah untuk unit *${unit.nama}* (plat ${unit.plate_no}) di cabang ${titleCase(unit.lokasi || "Mobix")}, harga ${formatRupiah(basePrice)}.`,
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-field px-3.5 py-3 text-[11px] leading-relaxed text-mid">
        Pembiayaan syariah dari SMS Finance. Tenor 12, 24, 36, dan 48 bulan; DP dihitung dari harga cash {formatRupiah(basePrice)}.
      </div>

      <div>
        <label className="mb-3 block text-xs font-semibold text-mid">
          Skema angsuran
          <select className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink"
            value={scheme ?? ""}
            onChange={(event) => {
              abortRef.current?.abort();
              setResponse(null);
              const value = event.target.value;
              setScheme(value === "advance" || value === "arrear" ? value : undefined);
            }}>
            <option value="">Sesuai pengaturan SMS Finance</option>
            <option value="advance">ADDM · Angsuran pertama masuk TDP</option>
            <option value="arrear">ADDB · Angsuran pertama di belakang</option>
          </select>
        </label>
        <div className="mb-3 flex gap-2">
          {(["DP %", "DP Rp", "Target TDP"] as const).map((label) => (
            <button key={label} type="button" aria-pressed={mode === label}
              className="rounded-lg border border-line px-3 py-2 text-xs font-bold aria-pressed:bg-ink aria-pressed:text-surface"
              onClick={() => {
                if (mode === label) return;
                editDP(String(DEFAULT_DP_PERCENT));
                setNominal("");
                setMode(label);
              }}>{label}</button>
          ))}
        </div>
        {mode !== "DP %" ? (
          <label className="block text-xs font-semibold text-mid">
            {mode === "Target TDP" ? "Target total bayar awal (Rp)" : "DP murni 15%–70% (Rp)"}
            <input inputMode="numeric" className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
              value={nominal ? amount.toLocaleString("id-ID") : ""}
              onChange={(event) => {
                abortRef.current?.abort();
                setResponse(null);
                setNominal(event.target.value.replace(/\D/g, ""));
              }} />
            {nominal && !dpValid && <span role="alert">Nominal di luar batas.</span>}
          </label>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between text-[12px] font-semibold text-mid">
              <span>Uang muka (DP)</span>
              <span className="text-ink">
                {dpValid ? formatRupiah(dpPreview) : "—"}
                {dpAmountOverride !== null && <span className="ml-1 text-[10px] text-teal-deep">(saran DP)</span>}
              </span>
            </div>
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <input
                inputMode="decimal"
                value={dpPercentInput}
                onChange={(e) => editDP(e.target.value)}
                aria-invalid={!dpValid}
                aria-label="Persentase DP syariah"
                className="w-full bg-transparent text-[14px] font-bold text-ink outline-none"
              />
              <span className="text-[13px] font-bold text-muted">%</span>
            </div>
            {!dpValid && <p role="alert" className="mb-2 text-xs text-red-700">Masukkan DP 15%–70%.</p>}
            <input
              type="range"
              min={MIN_DP_PERCENT}
              max={MAX_DP_PERCENT}
              step={1}
              value={dpValid ? dpPercent : MIN_DP_PERCENT}
              onChange={(e) => editDP(e.target.value)}
              aria-label="Geser persentase DP syariah"
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#E0E7E9] accent-ink"
            />
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-muted">
              <span>{MIN_DP_PERCENT}%</span>
              <span>{MAX_DP_PERCENT}%</span>
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={handleHitung}
        disabled={!dpValid || !price || loading}
        className="w-full rounded-[12px] bg-ink px-4 py-3 text-[13px] font-extrabold text-surface disabled:bg-ink/35"
      >
        {loading ? "Menghitung ke SMS Finance..." : "Hitung"}
      </button>

      <div className={`rounded-[14px] border border-line bg-surface-2 p-4 text-ink transition-opacity ${loading ? "opacity-60" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-[14px] font-extrabold text-ink">Hasil Simulasi Syariah</div>
          {sim && (
            <span className="text-[11px] font-semibold text-muted">
              {sim.target_tdp ? `Target TDP ${formatRupiah(sim.target_tdp)}` : `DP ${percentLabel(sim.dp_percent)} · ${formatRupiah(sim.dp_amount)}`}
            </span>
          )}
        </div>

        {!response && (
          <div className="mt-2.5 border-t border-line pt-2.5 text-[13px] font-semibold text-mid">
            {loading ? "Menghitung simulasi..." : dpValid ? "Tekan Hitung untuk melihat hasil." : mode === "Target TDP" ? "Masukkan target TDP sebelum menghitung." : "Periksa DP sebelum menghitung."}
          </div>
        )}

        {response && !response.ok && (
          <div className="mt-2.5 border-t border-line pt-2.5">
            <div className="text-[13px] font-extrabold text-ink">Simulasi syariah belum tersedia</div>
            <div className="mt-1 text-[11px] leading-[1.5] text-muted">{response.message}</div>
            <a
              href={jasmineHref}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex rounded-[10px] bg-ink px-3.5 py-2 text-[12px] font-bold text-surface"
            >
              Tanya Jasmine
            </a>
          </div>
        )}

        {sim && (
          <div className="mt-2.5 divide-y divide-line border-t border-line" data-syariah-tenors>
            {sim.tenors.map((t) =>
              t.status === "ok" ? (
                <div key={t.tenor} className="py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[12px] font-semibold text-mid">{t.tenor} bulan</div>
                    <div className="text-right text-[13px] font-extrabold text-ink">
                      {formatRupiah(t.installment ?? 0)}
                      <span className="text-[11px] font-semibold text-muted">/bln</span>
                    </div>
                  </div>
                  {!!sim.target_tdp && t.dp_amount && <div className="text-xs text-mid">DP {formatRupiah(t.dp_amount)} ({percentLabel(t.dp_percent ?? 0)})</div>}
                  <div className="mt-0.5 flex items-center justify-between gap-3 text-[11px] text-muted">
                    <span>Total bayar pertama</span>
                    <span className="font-bold text-ink">{formatRupiah(t.tdp ?? 0)}</span>
                  </div>
                </div>
              ) : (
                <div key={t.tenor} className="py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[12px] font-semibold text-mid">{t.tenor} bulan</div>
                    <div className="text-right text-[12px] font-bold text-[#B54708]">{sim.target_tdp ? "Target TDP tidak tersedia" : "Belum tersedia dengan DP ini"}</div>
                  </div>
                  {t.suggestion ? (
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] leading-[1.5] text-muted">
                      <span>
                        DP minimal {formatRupiah(t.suggestion.dp_amount)}: cicilan {formatRupiah(t.suggestion.installment)}/bln, total bayar pertama{" "}
                        {formatRupiah(t.suggestion.tdp)}
                      </span>
                      <button
                        type="button"
                        onClick={() => applySuggestion(t.suggestion!)}
                        className="rounded-[8px] border border-ink px-2.5 py-1 text-[11px] font-bold text-ink"
                      >
                        Pakai DP ini
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] leading-[1.5] text-muted">{t.error_message}</div>
                  )}
                </div>
              ),
            )}
          </div>
        )}

        {sim && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-[10px] bg-ink px-3.5 py-2 text-[12px] font-bold text-surface"
            >
              {copied ? "Tersalin" : "Salin simulasi"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(formatSyariahShareText(sim, unit.nama, unit.plate_no))}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-[10px] border border-ink px-3.5 py-2 text-[12px] font-bold text-ink"
            >
              Kirim via WhatsApp
            </a>
          </div>
        )}
      </div>
      <p className="m-0 text-[11px] text-muted">
        Total bayar pertama = {syariahTdpFormula(sim ?? {})}. Simulasi SMS Finance, belum termasuk persetujuan pembiayaan.
      </p>
    </div>
  );
}
