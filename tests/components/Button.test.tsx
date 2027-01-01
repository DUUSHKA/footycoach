import { fireEvent, render, screen } from "@testing-library/react";
import { Button, Card } from "@/components/ui";

describe("Button", () => {
  it("renders a link when href is given", () => {
    render(<Button href="/profile">Profile</Button>);
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
  });
  it("renders a button that defaults to type button and fires onClick", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    const b = screen.getByRole("button", { name: "Go" });
    expect(b).toHaveAttribute("type", "button");
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("can be disabled", () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Go</Button>);
    const b = screen.getByRole("button", { name: "Go" });
    expect(b).toBeDisabled();
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });
  it("supports submit type", () => {
    render(<Button type="submit" variant="secondary">Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "submit");
  });
});

describe("Card", () => {
  it("renders children", () => {
    render(<Card>Inside</Card>);
    expect(screen.getByText("Inside")).toBeInTheDocument();
  });
});

describe("Button danger variant", () => {
  it("renders a danger button", () => {
    render(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole("button", { name: "Delete" }).className).toMatch(/danger/);
  });
});

describe("Button full width", () => {
  it("fills its container as a button or a link", () => {
    render(
      <>
        <Button fullWidth>Go</Button>
        <Button fullWidth href="/x">Link</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Go" }).className).toMatch(/fullWidth/);
    expect(screen.getByRole("link", { name: "Link" }).className).toMatch(/fullWidth/);
  });
});
