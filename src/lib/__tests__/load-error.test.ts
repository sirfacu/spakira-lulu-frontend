import { describe, expect, it } from "vitest";
import { ApiError } from "../api";
import { loadErrorMessage } from "../load-error";
import { ACCESS_DENIED_MESSAGE } from "../roles";

describe("loadErrorMessage", () => {
  it("no confunde un fallo del servidor con falta de permiso", () => {
    expect(loadErrorMessage(new ApiError(403, "x"))).toBe(ACCESS_DENIED_MESSAGE);
    expect(loadErrorMessage(new ApiError(404, "x"))).toBe(ACCESS_DENIED_MESSAGE);
    expect(loadErrorMessage(new ApiError(500, "x"))).toMatch(/No pudimos cargar/);
    expect(loadErrorMessage(new Error("red"))).toMatch(/No pudimos cargar/);
  });
});
