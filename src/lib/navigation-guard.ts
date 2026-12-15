type NavigationGuard = (go: () => void) => void;

let activeGuard: NavigationGuard | null = null;

export function registerNavigationGuard(guard: NavigationGuard): () => void {
  activeGuard = guard;
  return () => {
    if (activeGuard === guard) activeGuard = null;
  };
}

export function confirmNavigation(go: () => void): void {
  if (activeGuard) {
    activeGuard(go);
  } else {
    go();
  }
}
