import "fake-indexeddb/auto";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Home from "@/app/page";

it("renders the app name, an analyse link and the train hub", async () => {
  render(<Home />);
  expect(screen.getByRole("heading", { name: "FootyCoach" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Analyse a clip" })).toHaveAttribute("href", "/analyze");
  expect(await screen.findByText("Player · Intermediate · 0 sessions")).toBeInTheDocument();
  expect(screen.getByRole("tablist", { name: "Categories" })).toBeInTheDocument();
});
