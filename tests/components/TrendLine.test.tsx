import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { TrendLine } from "@/components/ui";

const points = [
  { label: "1 Oct 2026", value: 58 },
  { label: "4 Oct 2026", value: 61 },
  { label: "9 Oct 2026", value: 72 },
];
const cy = (c: Element) => Number(c.getAttribute("cy"));

it("draws one point per value, higher values higher up", () => {
  const { container } = render(<TrendLine title="Power Shot scores" points={points} />);
  const dots = [...container.querySelectorAll("[data-point]")];
  expect(dots).toHaveLength(3);
  expect(cy(dots[2])).toBeLessThan(cy(dots[1]));
  expect(cy(dots[1])).toBeLessThan(cy(dots[0]));
});

it("lists every value as text and hides the drawing from screen readers", () => {
  const { container } = render(<TrendLine title="Power Shot scores" points={points} />);
  expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  const items = within(screen.getByRole("list", { name: "Power Shot scores" })).getAllByRole("listitem");
  expect(items.map((i) => i.textContent)).toEqual(["1 Oct 2026: 58", "4 Oct 2026: 61", "9 Oct 2026: 72"]);
});

it("stays finite when every value is the same", () => {
  const { container } = render(<TrendLine title="Flat" points={points.map((p) => ({ ...p, value: 100 }))} />);
  for (const d of container.querySelectorAll("[data-point]")) expect(Number.isFinite(cy(d))).toBe(true);
});
