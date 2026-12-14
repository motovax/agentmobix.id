import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { BottomNav, getBottomNavItems } from "../src/components/BottomNav";
import { HOT_DEALS_ENABLED } from "../src/lib/features";

// Lokasi mengimpor Leaflet yang membaca `window` saat modul dimuat,
// dan AuthProvider membaca `localStorage` di browser.
mock.module("../src/pages/Lokasi", () => ({
  Lokasi: () => null,
}));

mock.module("../src/components/InstallAppPrompt", () => ({
  InstallAppPrompt: () => null,
}));

mock.module("../src/lib/auth", () => ({
  useAuth: () => ({
    user: null,
    isLoading: false,
    login: async () => {},
    logout: () => {},
  }),
}));

const { default: App } = await import("../src/App");

function renderAppAt(path: string, hotDealsEnabled?: boolean) {
  const ssrContext: { redirectTo?: string } = {};
  const html = renderToStaticMarkup(
    <Router ssrPath={path} ssrContext={ssrContext}>
      <App
        requiresAgentLogin={false}
        {...(hotDealsEnabled === undefined ? {} : { hotDealsEnabled })}
      />
    </Router>,
  );
  return { html, redirectTo: ssrContext.redirectTo };
}

describe("feature flag Hot Deals sementara nonaktif", () => {
  test("HOT_DEALS_ENABLED bernilai false secara default", () => {
    expect(HOT_DEALS_ENABLED).toBe(false);
  });

  test("BottomNav menyembunyikan tab Hot Deals dan memakai grid-cols-3 saat flag false", () => {
    const items = getBottomNavItems();
    expect(items.map((item) => item.label)).toEqual([
      "Beranda",
      "Produk",
      "Lokasi",
    ]);

    const html = renderToStaticMarkup(
      <Router ssrPath="/">
        <BottomNav active="beranda" />
      </Router>,
    );

    expect(html).toContain("grid-cols-3");
    expect(html).not.toContain("grid-cols-4");
    expect(html).toContain("Beranda");
    expect(html).toContain("Produk");
    expect(html).toContain("Lokasi");
    expect(html).not.toContain("Hot Deals");
    expect(html).not.toContain("/hot-deals");
  });

  test("BottomNav menampilkan kembali 4 tab termasuk Hot Deals saat flag true", () => {
    const items = getBottomNavItems(true);
    expect(items.map((item) => item.label)).toEqual([
      "Beranda",
      "Produk",
      "Hot Deals",
      "Lokasi",
    ]);

    const html = renderToStaticMarkup(
      <Router ssrPath="/hot-deals">
        <BottomNav active="hot" hotDealsEnabled />
      </Router>,
    );

    expect(html).toContain("grid-cols-4");
    expect(html).not.toContain("grid-cols-3");
    expect(html).toContain("Hot Deals");
    expect(html).toContain('href="/hot-deals"');
  });

  test("route /hot-deals, /promo, dan /promo/:slug diarahkan ke Beranda (/) saat flag false", () => {
    for (const path of ["/hot-deals", "/promo", "/promo/diskon-spesial"]) {
      const { html, redirectTo } = renderAppAt(path);
      expect(redirectTo).toBe("/");
      expect(html).not.toContain("Hot Deals");
      expect(html).not.toContain("Penawaran &amp; Promo");
    }
  });

  test("route /hot-deals, /promo, dan /promo/:slug aktif kembali saat flag true", () => {
    const hotDeals = renderAppAt("/hot-deals", true);
    expect(hotDeals.redirectTo).toBeUndefined();
    expect(hotDeals.html).toContain("Hot Deals");

    const promoList = renderAppAt("/promo", true);
    expect(promoList.redirectTo).toBeUndefined();
    expect(promoList.html).toContain("Penawaran &amp; Promo");

    const promoDetail = renderAppAt("/promo/diskon-spesial", true);
    expect(promoDetail.redirectTo).toBeUndefined();
    expect(promoDetail.html).toContain("/promo");
  });
});
