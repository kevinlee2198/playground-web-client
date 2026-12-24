import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(user: {
  firstName?: string | null;
  lastName?: string | null;
  displayName: string;
}): string {
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first && last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }
  const display = user.displayName.trim();
  if (!display) return "?";
  return display.substring(0, 2).toUpperCase();
}

export function getFullName(user: {
  firstName?: string | null;
  lastName?: string | null;
  displayName: string;
}): string {
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first && last) return `${first} ${last}`;
  return user.displayName;
}
