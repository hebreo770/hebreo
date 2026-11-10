import { describe, expect, it } from "vitest";
import { isRole, panelPath, safeNextPath } from "@/modules/auth/roles";

describe("destino después de ingresar", () => {
  it.each(["/es/panel", "/he/panel/admin/usuarios", "/es/panel/perfil"])("acepta %s", (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    "https://malicioso.com",
    "//malicioso.com/es/panel",
    "/es/panel/../../malicioso",
    "/fr/panel",
    "/es/otra-cosa",
    "/es/panel?x=1",
    "\\\\malicioso.com",
    "",
    42,
    null,
  ])("rechaza %s", (path) => {
    expect(safeNextPath(path)).toBeNull();
  });
});

describe("roles", () => {
  it("cada rol tiene su panel", () => {
    expect(panelPath("es", "student")).toBe("/es/panel/alumno");
    expect(panelPath("he", "teacher")).toBe("/he/panel/profesor");
    expect(panelPath("es", "admin")).toBe("/es/panel/admin");
  });

  it("solo acepta roles conocidos", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("superadmin")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
