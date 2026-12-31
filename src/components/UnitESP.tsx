import type { ProductESP } from "../lib/mobix";

export function UnitGrade({ grade }: { grade?: string }) {
  if (!grade || grade === "unknown") return null;
  return (
    <span className="inline-block rounded-md bg-teal-tint px-1.5 py-0.5 text-[11px] font-semibold text-teal-deep">
      Grade {grade}
    </span>
  );
}

export function UnitESP({ esp }: { esp?: ProductESP }) {
  if (!esp) return null;
  const url = certificateURL(esp.certificate);
  return (
    <>
      <UnitGrade grade={esp.grade} />
      {url && (
        <a
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-teal-tint-border bg-teal-tint px-2.5 text-xs font-semibold text-teal-deep no-underline hover:underline"
          href={url.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          Sertifikat Car DNA <span aria-hidden="true">↗</span>
        </a>
      )}
    </>
  );
}

function certificateURL(value: string) {
  if (!value || value === "unknown") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}
