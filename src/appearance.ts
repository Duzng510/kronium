export type ThemePreference = "auto" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_KEY = "kronium:v1:theme";

export function clampThemePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "auto";
}

export function loadThemePreference(): ThemePreference {
  try {
    return clampThemePreference(localStorage.getItem(THEME_KEY));
  } catch {
    return "auto";
  }
}

export function saveThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, preference);
  } catch {
    // Out of storage, or the WebView blocks localStorage: the choice still applies for this session.
  }
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (preference === "light") return "light";
  if (preference === "dark") return "dark";
  return systemDark ? "dark" : "light";
}