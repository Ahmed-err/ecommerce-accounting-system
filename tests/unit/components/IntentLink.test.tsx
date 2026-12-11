import { createElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Record the prefetch value Next's Link receives as a data attribute.
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...rest }: any) =>
    createElement("a", { href, "data-prefetch": String(prefetch), ...rest }, children),
}));

import IntentLink from "@/components/IntentLink";

describe("IntentLink", () => {
  it("does not prefetch until the visitor shows intent", () => {
    render(<IntentLink href="/about">About</IntentLink>);
    expect(screen.getByRole("link", { name: "About" })).toHaveAttribute("data-prefetch", "false");
  });

  it.each([
    ["hover", (el: Element) => fireEvent.mouseEnter(el)],
    ["touch", (el: Element) => fireEvent.touchStart(el)],
    ["keyboard focus", (el: Element) => fireEvent.focus(el)],
  ])("restores default prefetching on %s", (_name, act) => {
    render(<IntentLink href="/about">About</IntentLink>);
    const link = screen.getByRole("link", { name: "About" });
    act(link);
    expect(link).toHaveAttribute("data-prefetch", "null");
  });

  it("keeps an explicit prefetch prop from the caller", () => {
    render(<IntentLink href="/login" prefetch={false}>Login</IntentLink>);
    const link = screen.getByRole("link", { name: "Login" });
    fireEvent.mouseEnter(link);
    expect(link).toHaveAttribute("data-prefetch", "false");
  });

  it("passes markup and the caller's handlers through", () => {
    const onMouseEnter = vi.fn();
    const onClick = vi.fn();
    render(
      <IntentLink href="/cart" className="btn" aria-label="Cart" onMouseEnter={onMouseEnter} onClick={onClick}>
        x
      </IntentLink>
    );
    const link = screen.getByRole("link", { name: "Cart" });
    expect(link).toHaveAttribute("href", "/cart");
    expect(link).toHaveClass("btn");
    fireEvent.mouseEnter(link);
    fireEvent.click(link);
    expect(onMouseEnter).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
