import { rm } from "node:fs/promises";
import { buildPlugin } from "@infinite-canvas/plugin-sdk/build";

await rm(new URL("./dist/", import.meta.url), { recursive: true, force: true });
await buildPlugin(import.meta.url);
