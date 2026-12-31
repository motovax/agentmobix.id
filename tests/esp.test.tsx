import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { UnitESP } from "../src/components/UnitESP";

test("Car DNA opens a web URL separately and shows the grade", () => {
  const html = renderToStaticMarkup(
    <UnitESP esp={{ certificate: "https://example.org/car", grade: "A" }} />,
  );
  expect(html).toContain("Grade A");
  expect(html).toContain('href="https://example.org/car"');
  expect(html).toContain('rel="noopener noreferrer"');
});

test("missing, broken and unsafe certificates do not create links", () => {
  for (const certificate of ["", "unknown", "javascript:alert(1)", "data:text/html,test"]) {
    expect(renderToStaticMarkup(<UnitESP esp={{ certificate, grade: "unknown" }} />)).toBe("");
  }
});
