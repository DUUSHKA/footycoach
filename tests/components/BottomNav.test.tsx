import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BottomNav } from "@/components/ui/BottomNav";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const current = () =>
  screen
    .getAllByRole("link")
    .filter((l) => l.getAttribute("aria-current") === "page")
    .map((l) => l.textContent);

it("links Train, Drills, Progress and Profile", () => {
  render(<BottomNav />);
  const nav = screen.getByRole("navigation", { name: "Main" });
  expect(nav).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Train" })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: "Drills" })).toHaveAttribute("href", "/drills");
  expect(screen.getAllByRole("link")).toHaveLength(4);
  expect(screen.getByRole("link", { name: "Progress" })).toHaveAttribute("href", "/progress");
  expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
});

it.each([
  ["/", "Train"],
  ["/technique/power", "Train"],
  ["/drills", "Drills"],
  ["/progress", "Progress"],
  ["/compare", "Progress"],
  ["/profile", "Profile"],
])("marks %s as %s", (path, label) => {
  pathname = path;
  render(<BottomNav />);
  expect(current()).toEqual([label]);
});

it("marks nothing on other routes", () => {
  pathname = "/analyze";
  render(<BottomNav />);
  expect(current()).toEqual([]);
});
