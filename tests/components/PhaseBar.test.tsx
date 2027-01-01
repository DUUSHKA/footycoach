import { render, screen } from "@testing-library/react";
import { PhaseBar } from "@/components/ui";

describe("PhaseBar", () => {
  it("clamps high scores to 100", () => {
    const { container } = render(<PhaseBar name="Approach" score={130} />);
    expect(screen.getByText("Approach")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(container.querySelector("[style]")).toHaveStyle("--value: 100%");
  });
  it("clamps negative scores to 0", () => {
    const { container } = render(<PhaseBar name="Strike" score={-5} />);
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(container.querySelector("[style]")).toHaveStyle("--value: 0%");
  });
});

it("writes the unit after the number", () => {
  render(<PhaseBar name="Overall" score={77} unit="%" />);
  expect(screen.getByText("77%")).toBeInTheDocument();
});
