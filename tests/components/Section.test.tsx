import { fireEvent, render, screen } from "@testing-library/react";
import { Section } from "@/components/ui";

describe("Section", () => {
  it("is collapsed by default and toggles on click", () => {
    render(
      <Section title="Details" meta="3 items">
        <p>Hidden body</p>
      </Section>,
    );
    const toggle = screen.getByRole("button", { name: /Details/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Hidden body")).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Hidden body")).toBeVisible();
    expect(screen.getByText("3 items")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("can start open", () => {
    render(
      <Section title="Open one" defaultOpen>
        <p>Body</p>
      </Section>,
    );
    expect(screen.getByRole("button", { name: /Open one/ })).toHaveAttribute("aria-expanded", "true");
  });
});

it("shows a decorative chevron that does not change the button's name", () => {
  render(
    <Section title="Details">
      <p>Body</p>
    </Section>,
  );
  const toggle = screen.getByRole("button", { name: "Details" });
  expect(toggle.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});
