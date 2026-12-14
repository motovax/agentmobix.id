import { Link } from "wouter";
import {
  NavProduk,
  NavHotDeals,
  NavHome,
  NavLokasi,
} from "./icons";
import { HOT_DEALS_ENABLED } from "../lib/features";
import type { ComponentType } from "react";

type NavItem = {
  href: string;
  label: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  key: string;
};

const ALL_ITEMS: NavItem[] = [
  { href: "/", label: "Beranda", Icon: NavHome, key: "beranda" },
  { href: "/katalog", label: "Produk", Icon: NavProduk, key: "produk" },
  { href: "/hot-deals", label: "Hot Deals", Icon: NavHotDeals, key: "hot" },
  { href: "/lokasi", label: "Lokasi", Icon: NavLokasi, key: "lokasi" },
];

export function getBottomNavItems(hotDealsEnabled = HOT_DEALS_ENABLED): NavItem[] {
  return hotDealsEnabled
    ? ALL_ITEMS
    : ALL_ITEMS.filter((item) => item.key !== "hot");
}

/** Floating sticky bottom tab bar (only shown on Beranda, per the design). */
export function BottomNav({
  active,
  hotDealsEnabled = HOT_DEALS_ENABLED,
}: {
  active: string;
  hotDealsEnabled?: boolean;
}) {
  const items = getBottomNavItems(hotDealsEnabled);
  const gridColsClass = items.length === 4 ? "grid-cols-4" : "grid-cols-3";

  return (
    <nav
      className={`fixed bottom-[calc(12px+env(safe-area-inset-bottom))] left-1/2 z-30 grid w-[calc(100%-28px)] max-w-[384px] -translate-x-1/2 ${gridColsClass} gap-1 rounded-3xl border border-line bg-surface p-2.5 shadow-nav`}
    >
      {items.map(({ href, label, Icon, key }) => {
        const isActive = key === active;
        const className = [
          "flex flex-col items-center gap-[3px] py-1.5 text-[10px] no-underline",
          isActive
            ? "rounded-2xl bg-teal-tint font-bold text-ink"
            : "font-semibold text-muted",
        ].join(" ");
        const content = <><Icon size={22} /><span>{label}</span></>;
        return href.startsWith("http") ? (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer" className={className}>
            {content}
          </a>
        ) : (
          <Link key={key} href={href} className={className}>
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
