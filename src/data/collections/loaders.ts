// 由 scripts/build-data.mjs 生成，请勿手改。
import type { CollectionId, RefItem } from "../../types";

export const collectionLoaders: Record<CollectionId, () => Promise<RefItem[]>> = {
    portrait: () => import("./portrait.json").then((module) => module.default as unknown as RefItem[]),
    costume: () => import("./costume.json").then((module) => module.default as unknown as RefItem[]),
    anime: () => import("./anime.json").then((module) => module.default as unknown as RefItem[]),
    dynasty: () => import("./dynasty.json").then((module) => module.default as unknown as RefItem[]),
    hair: () => import("./hair.json").then((module) => module.default as unknown as RefItem[]),
    expression: () => import("./expression.json").then((module) => module.default as unknown as RefItem[]),
    scene: () => import("./scene.json").then((module) => module.default as unknown as RefItem[]),
    light: () => import("./light.json").then((module) => module.default as unknown as RefItem[]),
    prop: () => import("./prop.json").then((module) => module.default as unknown as RefItem[]),
    furniture: () => import("./furniture.json").then((module) => module.default as unknown as RefItem[]),
};
