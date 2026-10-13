import { render, screen, within } from "@testing-library/react";
import { Radar } from "@/components/ui";

const axes = (values: number[]) =>
  ["Shooting", "Dribbling", "Passing", "First touch", "Defending", "Physical", "Freestyle", "Set pieces"].map(
    (label, i) => ({ label, value: values[i] }),
  );

const points = (el: Element | null) =>
  (el?.getAttribute("points") ?? "").trim().split(/\s+/).map((p) => p.split(",").map(Number));

describe("Radar", () => {
  it("draws 8 axes, 4 rings and a labelled polygon", () => {
    const { container } = render(<Radar title="Category averages" axes={axes([100, 50, 0, 0, 0, 0, 0, 0])} />);
    expect(container.querySelectorAll("[data-axis]")).toHaveLength(8);
    expect(container.querySelectorAll("[data-ring]")).toHaveLength(4);
    const labels = [...container.querySelectorAll("svg text")].map((t) => t.textContent);
    expect(labels).toEqual(["Shooting", "Dribbling", "Passing", "First touch", "Defending", "Physical", "Freestyle", "Set pieces"]);
    const poly = points(container.querySelector("[data-shape]"));
    expect(poly).toHaveLength(8);
    const [cx, cy] = poly[2]; // a zero value sits on the centre
    const [x0, y0] = poly[0]; // 100 at the top, straight up from the centre
    expect(x0).toBeCloseTo(cx);
    expect(y0).toBeLessThan(cy);
  });

  it("puts every point on the centre when all values are zero", () => {
    const { container } = render(<Radar title="Category averages" axes={axes([0, 0, 0, 0, 0, 0, 0, 0])} />);
    const poly = points(container.querySelector("[data-shape]"));
    expect(new Set(poly.map((p) => p.join(","))).size).toBe(1);
  });

  it("has a text alternative listing each value", () => {
    render(<Radar title="Category averages" axes={axes([66, 90, 0, 0, 0, 0, 0, 0])} />);
    const list = screen.getByRole("list", { name: "Category averages" });
    const items = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toBe("Shooting: 66");
    expect(items[1]).toBe("Dribbling: 90");
    expect(items).toHaveLength(8);
  });

  it("reads a note in place of the number when an axis has one", () => {
    const list = axes([66, 0, 0, 0, 0, 0, 0, 0]).map((a, i) => (i === 1 ? { ...a, note: "not trained" } : a));
    render(<Radar title="Category averages" axes={list} />);
    const items = within(screen.getByRole("list", { name: "Category averages" })).getAllByRole("listitem");
    expect(items[1].textContent).toBe("Dribbling: not trained");
    expect(items[0].textContent).toBe("Shooting: 66");
  });

  it("uses no inline colours", () => {
    const { container } = render(<Radar title="Category averages" axes={axes([10, 20, 30, 40, 50, 60, 70, 80])} />);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    expect(container.querySelector("[style]")).toBeNull();
  });
});
