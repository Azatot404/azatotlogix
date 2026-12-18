import { createTheme, type Theme } from "@mui/material/styles";

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "azatotlogix_theme_mode";

export function parseThemeMode(raw: string | null | undefined): ThemeMode | null {
  if (raw === "dark" || raw === "light") return raw;
  return null;
}

export function resolveInitialThemeMode(
  savedValue: string | null | undefined,
  prefersDark: boolean,
): ThemeMode {
  return parseThemeMode(savedValue) ?? (prefersDark ? "dark" : "light");
}

export function createAppTheme(mode: ThemeMode): Theme {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? "#60a5fa" : "#1976d2",
        light: isDark ? "#93c5fd" : "#42a5f5",
        dark: isDark ? "#2563eb" : "#1565c0",
        ...(isDark ? { 50: "rgba(96, 165, 250, 0.16)" } : { 50: "#eff6ff" }),
      },
      secondary: {
        main: isDark ? "#c084fc" : "#9c27b0",
      },
      warning: {
        main: isDark ? "#fbbf24" : "#ed6c02",
        light: isDark ? "#fcd34d" : "#ff9800",
        ...(isDark ? { 50: "rgba(251, 191, 36, 0.14)" } : { 50: "#fffbeb" }),
      },
      success: {
        main: isDark ? "#4ade80" : "#2e7d32",
        light: isDark ? "#86efac" : "#4caf50",
        ...(isDark ? { 50: "rgba(74, 222, 128, 0.14)" } : { 50: "#f0fdf4" }),
      },
      background: {
        default: isDark ? "#0f172a" : "#f8fafc",
        paper: isDark ? "#1e293b" : "#ffffff",
      },
      text: {
        primary: isDark ? "#f1f5f9" : "#0f172a",
        secondary: isDark ? "#94a3b8" : "#475569",
      },
      divider: isDark ? "rgba(148, 163, 184, 0.2)" : "rgba(15, 23, 42, 0.12)",
      ...(isDark
        ? {
            grey: {
              50: "#1e293b",
              100: "#263348",
              200: "#334155",
              300: "#475569",
              400: "#64748b",
              500: "#94a3b8",
              600: "#cbd5e1",
              700: "#e2e8f0",
              800: "#f1f5f9",
              900: "#f8fafc",
            },
          }
        : {}),
    },
    components: {
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: ({ theme }) => ({
            backgroundColor:
              theme.palette.mode === "dark" ? "#334155" : "rgba(15, 23, 42, 0.92)",
            color: "#f8fafc",
            border:
              theme.palette.mode === "dark"
                ? "1px solid rgba(148, 163, 184, 0.28)"
                : "none",
          }),
          arrow: ({ theme }) => ({
            color:
              theme.palette.mode === "dark" ? "#334155" : "rgba(15, 23, 42, 0.92)",
          }),
        },
      },
    },
  });
}
