import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { CreditSimulationBox, SIM_TABS } from "../src/components/CreditSimulationBox";
import { FloatingPicAgentCta } from "../src/components/FloatingPicAgentCta";
import type { ProductDetail } from "../src/lib/mobix";

const sampleUnit: ProductDetail = {
  id: 123,
  slug: "honda-hrv-2019",
  nama: "Honda HR-V 1.5 E 2019",
  plate_no: "B 1234 XYZ",
  lokasi: "Jakarta",
  brand: "Honda",
  type: "HR-V",
  year: 2019,
  category: "SUV",
  color: "Putih",
  transmisi: "AT",
  odometer: 45000,
  harga: 180_000_000,
  tdp: 20_000_000,
  cicilan: 4_500_000,
  status: "Available",
  deskripsi: "",
  notes_unit: "",
  stnk_expiry: "2027-01-01",
  bpkb_name: "Perorangan",
  spesifikasi: [],
  kelengkapan_dokumen: {},
  galeri: [],
  video: [],
  harga_sejenis: [],
  pembiayaan: {
    eligible: true,
    status: "eligible",
    message: "",
  },
};

describe("CreditSimulationBox 3 tab & defaultOpen", () => {
  test("SIM_TABS menampilkan 3 tab: Syariah, Reguler, dan DP Minim", () => {
    expect(SIM_TABS).toEqual([
      { id: "syariah", label: "Syariah" },
      { id: "reguler", label: "Reguler" },
      { id: "dpminim", label: "DP Minim" },
    ]);
  });

  test("langsung terbuka saat defaultOpen=true dan menampilkan 3 tab dalam grid-cols-3", () => {
    const html = renderToStaticMarkup(
      <CreditSimulationBox unit={sampleUnit} price={sampleUnit.harga} defaultOpen />,
    );

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Simulasi Hitung Kredit");
    expect(html).toContain("grid-cols-3");
    expect(html).toContain("Syariah");
    expect(html).toContain("Reguler");
    expect(html).toContain("DP Minim");
  });

  test("tetap menyediakan tombol Cek DP Minim 60 bulan untuk unit yang tidak eligible DSF", () => {
    const nonEligibleUnit: ProductDetail = {
      ...sampleUnit,
      pembiayaan: {
        eligible: false,
        status: "not_eligible",
        message: "Pembiayaan DSF tidak tersedia untuk unit ini.",
      },
    };
    const html = renderToStaticMarkup(
      <CreditSimulationBox unit={nonEligibleUnit} price={nonEligibleUnit.harga} defaultOpen />,
    );

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Cek DP Minim 60 bulan");
  });
});

describe("ShareSheet tanpa DpMinimSummaryCard duplikat", () => {
  test("tidak lagi mengimpor atau merender DpMinimSummaryCard standalone dan tetap membuka kalkulator 3 tab", () => {
    const shareSheetSource = readFileSync(
      resolve(import.meta.dir, "../src/pages/ShareSheet.tsx"),
      "utf8",
    );

    expect(shareSheetSource).not.toContain("DpMinimSummaryCard");
    expect(shareSheetSource).not.toContain("defaultDpMinimLoading");
    expect(shareSheetSource).toContain("fetchDpMinimPackage");
    expect(shareSheetSource).toContain("CreditSimulationBox");
    expect(shareSheetSource).toContain("defaultOpen");
  });
});

describe("FloatingPicAgentCta", () => {
  test("menampilkan label Tanya PIC tanpa terpotong", () => {
    const html = renderToStaticMarkup(<FloatingPicAgentCta unit={sampleUnit} />);

    expect(html).toContain("Tanya PIC");
    expect(html).not.toMatch(/>\s*PIC\s*</);
    expect(html).toContain("whitespace-nowrap");
    expect(html).toContain("right-0");
  });
});
