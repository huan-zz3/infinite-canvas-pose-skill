import { z } from "zod";
import { defineCommand } from "@infinite-canvas/plugin-sdk";
import type { PluginAgentTool, PluginCommand } from "@infinite-canvas/plugin-sdk";
import type { CollectionId } from "../types";
import { COLLECTION_IDS, collectionTitle, loadCollection, loadGallery } from "../lib/data";

const collectionSchema = z.enum(COLLECTION_IDS as [CollectionId, ...CollectionId[]]);
const angleSchema = z.enum(["front", "diag", "side", "high", "low"]);
const tierSchema = z.enum(["L0", "L1", "L2", "L3"]);

export const searchInput = z.object({
    query: z.string().optional(),
    kind: z.enum(["pose", "reference", "all"]).optional(),
    collection: collectionSchema.optional(),
    family: z.string().optional(),
    category: z.string().optional(),
    angle: angleSchema.optional(),
    tier: tierSchema.optional(),
    limit: z.number().int().min(1).max(50).optional(),
}).strict();

const searchItemSchema = z.object({
    kind: z.enum(["pose", "reference"]),
    id: z.string(),
    title: z.string(),
    subtitle: z.string(),
    thumb: z.string(),
    collection: z.string().optional(),
}).strict();

export const searchOutput = z.object({
    total: z.number().int().nonnegative(),
    items: z.array(searchItemSchema),
}).strict();

type SearchInput = z.infer<typeof searchInput>;
type SearchOutput = z.infer<typeof searchOutput>;
type SearchItem = SearchOutput["items"][number];

const searchDefinition = defineCommand({
    id: "infinite-canvas-pose-skill:search",
    scope: "workspace",
    input: searchInput,
    output: searchOutput,
});

export const searchCommand: PluginCommand<SearchInput, SearchOutput> = {
    command: searchDefinition,
    title: "搜索姿势与参考",
    run: async (input, context) => {
        const kind = input.kind ?? "all";
        const query = (input.query ?? "").trim().toLowerCase();
        const limit = input.limit ?? 20;
        const signal = context.signal;
        signal.throwIfAborted();

        if (kind === "reference" && (input.family || input.angle || input.tier)) {
            throw new Error("参考搜索只支持 query、collection 与 category 筛选。");
        }
        if (kind === "pose" && input.collection) {
            throw new Error("姿势搜索不使用 collection，请改用 family 或 category。");
        }

        const poses: SearchItem[] = [];
        if (kind !== "reference") {
            const items = await loadGallery();
            signal.throwIfAborted();
            for (const item of items) {
                if (query && !item.search.toLowerCase().includes(query)) continue;
                if (input.family && item.family !== input.family) continue;
                if (input.category && item.category !== input.category) continue;
                if (input.angle && item.angleKey !== input.angle) continue;
                if (input.tier && item.tier !== input.tier) continue;
                poses.push({
                    kind: "pose",
                    id: item.id,
                    title: item.name,
                    subtitle: `${item.family} · ${item.category} · ${item.angle}`,
                    thumb: item.thumb,
                });
            }
        }

        const references: SearchItem[] = [];
        if (kind !== "pose") {
            const ids = input.collection ? [input.collection] : COLLECTION_IDS;
            const groups = await Promise.all(ids.map(async (id) => ({ id, items: await loadCollection(id) })));
            signal.throwIfAborted();
            for (const group of groups) {
                for (const item of group.items) {
                    if (query) {
                        const haystack = [item.title, item.zh, item.en, item.ja, ...(item.tags ?? [])]
                            .filter((part): part is string => Boolean(part))
                            .join(" ")
                            .toLowerCase();
                        if (!haystack.includes(query)) continue;
                    }
                    if (input.category && item.category !== input.category) continue;
                    const title = collectionTitle(group.id);
                    references.push({
                        kind: "reference",
                        id: item.id,
                        title: item.title,
                        subtitle: item.category ? `${title} · ${item.category}` : title,
                        thumb: item.images.thumb,
                        collection: group.id,
                    });
                }
            }
        }

        const all = [...poses, ...references];
        return { total: all.length, items: all.slice(0, limit) };
    },
};

export const searchTool: PluginAgentTool = {
    command: searchDefinition,
    readOnly: true,
    description: "只读搜索姿势图集与角色参考，返回 kind、collection、id、title 等元数据，不修改画布。先调用本工具找到条目 ID，再用 insert 工具把条目插入画布。",
};
