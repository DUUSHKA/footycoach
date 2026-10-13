import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Tabs } from "@/components/ui";

const TABS = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Beta" },
  { id: "c", label: "Gamma" },
] as const;

function Harness() {
  const [active, setActive] = useState<"a" | "b" | "c">("a");
  return (
    <Tabs label="Things" tabs={TABS} active={active} onChange={setActive}>
      <p>{`Panel ${active}`}</p>
    </Tabs>
  );
}

describe("Tabs", () => {
  it("renders a labelled tablist with one selected tab and a linked panel", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Things" })).toBeInTheDocument();
    const alpha = screen.getByRole("tab", { name: "Alpha" });
    expect(alpha).toHaveAttribute("aria-selected", "true");
    expect(alpha).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel", { name: "Alpha" })).toHaveTextContent("Panel a");
  });

  it("switches on click and moves with arrow keys, wrapping", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("tab", { name: "Beta" }));
    expect(screen.getByRole("tabpanel", { name: "Beta" })).toHaveTextContent("Panel b");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Beta" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Gamma" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Gamma" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Alpha" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Gamma" })).toHaveAttribute("aria-selected", "true");
  });
});
