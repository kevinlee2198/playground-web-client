import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmNavigation, registerNavigationGuard } from "@/lib/navigation-guard";

const unregisters: Array<() => void> = [];

function register(guard: (go: () => void) => void): () => void {
  const unregister = registerNavigationGuard(guard);
  unregisters.push(unregister);
  return unregister;
}

afterEach(() => {
  unregisters.splice(0).forEach((unregister) => unregister());
});

describe("confirmNavigation", () => {
  it("calls go at once when no guard is registered", () => {
    const go = vi.fn();

    confirmNavigation(go);

    expect(go).toHaveBeenCalledTimes(1);
  });

  it("hands go to the registered guard instead of calling it", () => {
    const guard = vi.fn();
    const go = vi.fn();
    register(guard);

    confirmNavigation(go);

    expect(guard).toHaveBeenCalledTimes(1);
    expect(guard).toHaveBeenCalledWith(go);
    expect(go).not.toHaveBeenCalled();
  });

  it("calls go at once again after the guard unregisters", () => {
    const guard = vi.fn();
    const go = vi.fn();
    const unregister = register(guard);

    unregister();
    confirmNavigation(go);

    expect(guard).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("a stale unregister does not remove a newer guard", () => {
    const guardA = vi.fn();
    const guardB = vi.fn();
    const go = vi.fn();
    const unregisterA = register(guardA);
    register(guardB);

    unregisterA();
    confirmNavigation(go);

    expect(guardB).toHaveBeenCalledWith(go);
    expect(guardA).not.toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
  });
});
