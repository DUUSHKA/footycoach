import { render, screen } from "@testing-library/react";
import { ScoreDisplay } from "@/components/ui";

describe("ScoreDisplay", () => {
  it("rounds the score", () => {
    render(<ScoreDisplay score={71.6} label="Overall" />);
    expect(screen.getByText("72")).toBeInTheDocument();
    expect(screen.getByText("Overall")).toBeInTheDocument();
  });
  it("shows signed deltas", () => {
    const { rerender } = render(<ScoreDisplay score={50} delta={6} />);
    expect(screen.getByText("+6")).toBeInTheDocument();
    rerender(<ScoreDisplay score={50} delta={-3} />);
    expect(screen.getByText("-3")).toBeInTheDocument();
  });
  it("shows confidence", () => {
    render(<ScoreDisplay score={50} confidence={84} />);
    expect(screen.getByText("84% confidence")).toBeInTheDocument();
  });
});

it("explains the change only when there is one", () => {
  const { rerender } = render(<ScoreDisplay score={50} delta={6} deltaNote="since last time" />);
  expect(screen.getByText("since last time")).toBeInTheDocument();
  rerender(<ScoreDisplay score={50} deltaNote="since last time" />);
  expect(screen.queryByText("since last time")).not.toBeInTheDocument();
});
