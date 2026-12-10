import { z } from "zod";
import { defineCommand } from "@infinite-canvas/plugin-sdk";
import type { PluginAgentTool, PluginCanvas, PluginCommand, Position } from "@infinite-canvas/plugin-sdk";
import type { CollectionId, TrayEntry, TrayState } from "../types";
import {
    buildTrayEntry,
    COLLECTION_IDS,
    loadCollection,
    loadGallery,
    slotLabel,
    trayText,
} from "../lib/data";
import { INSERT_BLOCK_WIDTH, INSERT_GAP, insertTray } from "../lib/insert";

const collectionSchema = z.enum(COLLECTION_IDS as [CollectionId, ...CollectionId[]]);

const insertItemSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("pose"),
        id: z.string().min(1),
    }).strict(),
    z.object({
        kind: z.literal("reference"),
        collection: collectionSchema,
        id: z.string().min(1),
    }).strict(),
]);

export const insertInput = z.object({
    items: z.array(insertItemSchema).min(1).max(11),
    prompt: z.string().optional(),
}).strict();

export const insertOutput = z.object({
    nodeIds: z.array(z.string()),
    prompt: z.string(),
}).strict();

type InsertInput = z.infer<typeof insertInput>;
type InsertOutput = z.infer<typeof insertOutput>;
type InsertItem = z.infer<typeof insertItemSchema>;

const insertDefinition = defineCommand({
    id: "infinite-canvas-pose-skill:insert",
    scope: "project",
    input: insertInput,
    output: insertOutput,
});

async function resolveEntry(item: InsertItem, signal: AbortSignal): Promise<TrayEntry> {
    if (item.kind === "pose") {
        const poses = await loadGallery();
        signal.throwIfAborted();
        const pose = poses.find((candidate) => candidate.id === item.id);
        if (!pose) throw new Error(`未找到姿势条目：${item.id}`);
        return buildTrayEntry("pose", pose);
    }
    const items = await loadCollection(item.collection);
    signal.throwIfAborted();
    const ref = items.find((candidate) => candidate.id === item.id);
    if (!ref) throw new Error(`参考条目不存在：${item.collection}/${item.id}`);
    return buildTrayEntry("ref", ref);
}

/** 优先放在当前选中节点右侧并垂直居中；没有选中时放在所有节点右侧，画布为空才退回原点。 */
function insertCenter(canvas: PluginCanvas): Position {
    const selected = new Set(canvas.getSelectedIds());
    if (selected.size) {
        const nodes = canvas.getNodes().filter((node) => selected.has(node.id));
        if (nodes.length) {
            let right = -Infinity;
            let top = Infinity;
            let bottom = -Infinity;
            for (const node of nodes) {
                right = Math.max(right, node.position.x + node.width);
                top = Math.min(top, node.position.y);
                bottom = Math.max(bottom, node.position.y + node.height);
            }
            return { x: right + INSERT_GAP + INSERT_BLOCK_WIDTH / 2, y: (top + bottom) / 2 };
        }
    }
    const all = canvas.getNodes();
    if (!all.length) return { x: 0, y: 0 };
    let right = -Infinity;
    let minY = Infinity;
    for (const node of all) {
        right = Math.max(right, node.position.x + node.width);
        minY = Math.min(minY, node.position.y);
    }
    // 无选中节点时，整块左边缘落在所有节点右边界之外 120 处，避免与既有节点重叠。
    return { x: right + 120 + INSERT_BLOCK_WIDTH / 2, y: minY };
}

export const insertCommand: PluginCommand<InsertInput, InsertOutput> = {
    command: insertDefinition,
    title: "插入姿势参考",
    run: async (input, context) => {
        const canvas = context.canvas;
        if (!canvas) throw new Error("插入命令需要在作品画布中执行。");
        const signal = context.signal;
        signal.throwIfAborted();

        const tray: TrayState = {};
        for (const item of input.items) {
            const entry = await resolveEntry(item, signal);
            signal.throwIfAborted();
            const existing = tray[entry.slot];
            if (existing && existing.id !== entry.id) {
                throw new Error(`托盘槽位「${slotLabel(entry.slot)}」只能放入一个条目：${existing.title} / ${entry.title}`);
            }
            tray[entry.slot] = entry;
        }

        const prompt = input.prompt?.trim() || trayText(tray);
        const result = await insertTray(canvas, insertCenter(canvas), tray, { signal, prompt: prompt || undefined });
        return { nodeIds: result.nodeIds, prompt };
    },
};

export const insertTool: PluginAgentTool = {
    command: insertDefinition,
    description: "把姿势或角色参考条目原子插入当前画布，生成图片节点与提示词文本节点，返回新节点 ID。先用 search 工具取得 kind、collection 与 id，再调用本工具；插入在一次事务内完成。",
};
