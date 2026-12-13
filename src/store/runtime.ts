/** Kept separate so data-loader tests can exercise the production code path. */
export const IS_TEST_ENV =
  (typeof process !== "undefined" && process.env?.NODE_ENV === "test") ||
  (import.meta as any).env?.MODE === "test" ||
  Boolean((import.meta as any).env?.VITEST);
