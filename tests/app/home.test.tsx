import { render, screen } from "@testing-library/react";
import Home from "@/app/page";

it("renders the app name and a profile link", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { name: "FootyCoach" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
});
