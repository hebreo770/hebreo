import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { isSameOrigin, publicOrigin } from "@/modules/security/origin";

function request(headers: Record<string, string>) {
  return new NextRequest("http://localhost:10000/api/session", { method: "POST", headers });
}

describe("origen de los pedidos", () => {
  afterEach(() => {
    delete process.env.RENDER_EXTERNAL_URL;
  });

  it("acepta la dirección pública detrás del intermediario de Render", () => {
    const req = request({ origin: "https://vivi-academia.onrender.com", "x-forwarded-host": "vivi-academia.onrender.com", "x-forwarded-proto": "https" });
    expect(isSameOrigin(req)).toBe(true);
    expect(publicOrigin(req)).toBe("https://vivi-academia.onrender.com");
  });

  it("acepta la dirección configurada aunque falten las cabeceras", () => {
    process.env.RENDER_EXTERNAL_URL = "https://vivi-academia.onrender.com";
    expect(isSameOrigin(request({ origin: "https://vivi-academia.onrender.com" }))).toBe(true);
  });

  it("rechaza otros sitios y pedidos sin origen", () => {
    expect(isSameOrigin(request({ origin: "https://sitio-malo.com", "x-forwarded-host": "vivi-academia.onrender.com", "x-forwarded-proto": "https" }))).toBe(false);
    expect(isSameOrigin(request({}))).toBe(false);
  });

  it("en la PC sigue funcionando con localhost", () => {
    expect(isSameOrigin(new NextRequest("http://localhost:3100/api/session", { method: "POST", headers: { origin: "http://localhost:3100" } }))).toBe(true);
  });

  it("ignora un host con caracteres raros", () => {
    expect(publicOrigin(request({ "x-forwarded-host": "malo.com/@x", "x-forwarded-proto": "https" }))).toBe("http://localhost:10000");
  });
});
