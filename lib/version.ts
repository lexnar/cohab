import pkg from "../package.json";

// Which build this is: the app version, the exact commit, and whether it's the live site or a
// test (preview) build. Shown in Settings so we always know what a device is running.
export const VERSION = {
  app: pkg.version,
  commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "local",
  test: process.env.VERCEL_ENV === "preview",
};
