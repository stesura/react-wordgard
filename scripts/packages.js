// The published packages, in publishing order (the views depend on the core), for the scripts that
// pack and release them.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const packages = ["core", "react", "vue", "svelte"].map((dir) =>
  join(root, "packages", dir)
);
