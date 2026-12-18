import test from "node:test";
import assert from "node:assert/strict";
import { createAppTheme, resolveInitialThemeMode } from "../lib/theme";

test("resolveInitialThemeMode prefers saved value and falls back to OS preference", () => {
  assert.equal(resolveInitialThemeMode("dark", false), "dark");
  assert.equal(resolveInitialThemeMode("light", true), "light");
  assert.equal(resolveInitialThemeMode(null, true), "dark");
  assert.equal(resolveInitialThemeMode(undefined, false), "light");
  assert.equal(resolveInitialThemeMode("unknown", true), "dark");
});

test("createAppTheme builds contrasting light and dark MUI palettes", () => {
  const light = createAppTheme("light");
  const dark = createAppTheme("dark");

  assert.equal(light.palette.mode, "light");
  assert.equal(dark.palette.mode, "dark");
  assert.equal(dark.palette.background.default, "#0f172a");
  assert.equal(dark.palette.background.paper, "#1e293b");
  assert.equal(dark.palette.grey[50], "#1e293b");
  assert.equal(dark.palette.grey[100], "#263348");
  assert.ok(dark.components?.MuiTooltip?.styleOverrides?.tooltip);
  assert.ok(light.components?.MuiTooltip?.styleOverrides?.tooltip);
});
