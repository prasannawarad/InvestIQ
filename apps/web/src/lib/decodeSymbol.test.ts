import { expect, it } from "vitest";
import { decodeSymbol } from "./decodeSymbol";

it("decodes a symbol and survives a broken escape", () => {
  expect(decodeSymbol("BRK%2EB")).toBe("BRK.B");
  expect(decodeSymbol("%E0%A4%A")).toBe("%E0%A4%A");
  expect(decodeSymbol(undefined)).toBe("");
});
