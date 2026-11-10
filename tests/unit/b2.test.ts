import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { findBucketId } = await import("@/modules/media/storage");

describe("depósito de Backblaze en la respuesta de autorización", () => {
  it("formato con bucketId y bucketName (API v3)", () => {
    expect(findBucketId({ bucketId: "abc", bucketName: "videos" }, "videos")).toBe("abc");
  });
  it("formato con lista de depósitos", () => {
    expect(findBucketId({ buckets: [{ id: "x", name: "otro" }, { id: "y", name: "videos" }] }, "videos")).toBe("y");
  });
  it("sin coincidencia devuelve null", () => {
    expect(findBucketId({ bucketId: "abc", bucketName: "otro" }, "videos")).toBeNull();
    expect(findBucketId(undefined, "videos")).toBeNull();
  });
});
