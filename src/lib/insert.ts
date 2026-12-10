import type { CanvasDocumentOp, CanvasNodeData, PluginCanvas, Position } from "@infinite-canvas/plugin-sdk";
import type { TrayEntry, TrayState } from "../types";
import { TRAY_SLOTS } from "./tray-slots";
import { REFERENCE_NODE_TYPE } from "../nodes/reference";
import { slotLabel, trayText } from "./data";
import { imageUrl } from "./image-source";

/** 插入布局常量：图片固定宽 240、最多 3 列、间距 24，提示词文本框在其下方。 */
export const INSERT_IMAGE_WIDTH = 240;
export const INSERT_COLUMNS = 3;
export const INSERT_GAP = 24;
export const INSERT_TEXT_WIDTH = 420;
export const INSERT_TEXT_HEIGHT = 200;
/** 3 列铺满时的整体宽度，命令层用它估算选中节点右侧的落点。 */
export const INSERT_BLOCK_WIDTH = INSERT_COLUMNS * INSERT_IMAGE_WIDTH + (INSERT_COLUMNS - 1) * INSERT_GAP;

const PRELOAD_TIMEOUT_MS = 10_000;

export type InsertImageInput = { entry: TrayEntry; naturalWidth: number; naturalHeight: number };
export type InsertRect = { x: number; y: number; width: number; height: number };
export type InsertLayout = { images: InsertRect[]; text: InsertRect | null };

function urlSnippet(url: string): string {
    try {
        const parsed = new URL(url);
        const tail = parsed.pathname.split("/").filter(Boolean).pop() ?? "";
        return `${parsed.host}/${tail}`.slice(0, 96);
    } catch {
        return url.slice(0, 96);
    }
}

/** 预载图片取得原始尺寸；10 秒超时，错误信息带地址片段；传入 signal 时中止即 reject。 */
export function preloadImage(url: string, signal?: AbortSignal): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        if (!url.trim()) {
            reject(new Error("图片地址为空。"));
            return;
        }
        const abortError = () => signal?.reason ?? new DOMException("图片预载已中止。", "AbortError");
        if (signal?.aborted) {
            reject(abortError());
            return;
        }
        const image = new Image();
        let settled = false;
        const finish = (action: () => void) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            image.onload = null;
            image.onerror = null;
            signal?.removeEventListener("abort", onAbort);
            action();
        };
        const onAbort = () => finish(() => reject(abortError()));
        if (signal) signal.addEventListener("abort", onAbort, { once: true });
        const timer = window.setTimeout(() => {
            finish(() => reject(new Error(`图片加载超时（10 秒）：${urlSnippet(url)}`)));
        }, PRELOAD_TIMEOUT_MS);
        image.onload = () => {
            const width = image.naturalWidth;
            const height = image.naturalHeight;
            if (!width || !height) {
                finish(() => reject(new Error(`图片尺寸无效：${urlSnippet(url)}`)));
                return;
            }
            finish(() => resolve({ width, height }));
        };
        image.onerror = () => finish(() => reject(new Error(`图片加载失败：${urlSnippet(url)}`)));
        image.decoding = "async";
        image.src = url;
    });
}

function imageHeight(input: InsertImageInput): number {
    if (input.naturalWidth <= 0 || input.naturalHeight <= 0) {
        throw new Error(`图片尺寸无效，无法排版：${input.entry.title}`);
    }
    return Math.max(1, Math.round(INSERT_IMAGE_WIDTH * input.naturalHeight / input.naturalWidth));
}

/**
 * 纯函数：按 3 列网格排版图片，提示词文本框放在网格下方，整体以 center 为中心。
 */
export function computeInsertLayout(entries: InsertImageInput[], center: Position): InsertLayout {
    if (!entries.length) return { images: [], text: null };

    const rows: InsertImageInput[][] = [];
    for (let index = 0; index < entries.length; index += INSERT_COLUMNS) {
        rows.push(entries.slice(index, index + INSERT_COLUMNS));
    }
    const columns = Math.max(...rows.map((row) => row.length));
    const rowHeights = rows.map((row) => Math.max(...row.map(imageHeight)));
    const gridWidth = columns * INSERT_IMAGE_WIDTH + (columns - 1) * INSERT_GAP;
    const gridHeight = rowHeights.reduce((total, height) => total + height, 0) + (rows.length - 1) * INSERT_GAP;
    const blockWidth = Math.max(gridWidth, INSERT_TEXT_WIDTH);
    const blockHeight = gridHeight + INSERT_GAP + INSERT_TEXT_HEIGHT;
    const originX = center.x - blockWidth / 2;
    const originY = center.y - blockHeight / 2;

    const images: InsertRect[] = [];
    let y = originY;
    rows.forEach((row, rowIndex) => {
        let x = originX;
        for (const input of row) {
            const height = imageHeight(input);
            images.push({ x, y, width: INSERT_IMAGE_WIDTH, height });
            x += INSERT_IMAGE_WIDTH + INSERT_GAP;
        }
        y += rowHeights[rowIndex] + INSERT_GAP;
    });

    return {
        images,
        text: {
            x: originX,
            y: originY + gridHeight + INSERT_GAP,
            width: INSERT_TEXT_WIDTH,
            height: INSERT_TEXT_HEIGHT,
        },
    };
}

export type InsertPlacement = {
    center: Position;
    /** 连线目标：仅当恰好选中一个可连接的媒体节点时给出，否则只落位不连线。 */
    connectToNodeId?: string;
};

/** 可作为连线来源的节点类型；group / text / 本插件参考节点都不连线。 */
const CONNECT_SOURCE_TYPES = new Set(["image", "video", "audio"]);

/**
 * 插入落点：有选中节点 → 块放在选中包围盒右侧并垂直居中；
 * 无选中 → 所有节点右侧；画布为空 → fallbackCenter（通常是视图中心）。
 * 连线规则（防误连）：仅当恰好 1 个选中节点、类型 ∈ {image, video, audio}
 * 且不是本插件参考节点时返回 connectToNodeId；其余情况只落位，不报错。
 */
export function resolveInsertPlacement(canvas: PluginCanvas, fallbackCenter: Position): InsertPlacement {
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
            const center = { x: right + INSERT_GAP + INSERT_BLOCK_WIDTH / 2, y: (top + bottom) / 2 };
            if (selected.size === 1 && nodes.length === 1) {
                const target = nodes[0];
                if (CONNECT_SOURCE_TYPES.has(target.type) && target.type !== REFERENCE_NODE_TYPE) {
                    return { center, connectToNodeId: target.id };
                }
            }
            return { center };
        }
    }
    const all = canvas.getNodes();
    if (!all.length) return { center: fallbackCenter };
    let right = -Infinity;
    let minY = Infinity;
    for (const node of all) {
        right = Math.max(right, node.position.x + node.width);
        minY = Math.min(minY, node.position.y);
    }
    // 无选中节点时，整块左边缘落在所有节点右边界之外 120 处，避免与既有节点重叠。
    return { center: { x: right + 120 + INSERT_BLOCK_WIDTH / 2, y: minY } };
}

export type InsertTrayOptions = {
    signal?: AbortSignal;
    /** 覆盖默认的托盘拼接文本，用于 Agent 带入额外提示词。 */
    prompt?: string;
    /** 每个图片节点都连线到该节点；目标缺失或为 group 时降级为不连线。 */
    connectToNodeId?: string;
};

/** 托盘内按固定槽位顺序取条目。 */
function trayEntries(tray: TrayState): TrayEntry[] {
    return TRAY_SLOTS
        .map(({ slot }) => tray[slot])
        .filter((entry): entry is TrayEntry => Boolean(entry));
}

function imageTitle(entry: TrayEntry): string {
    return `${slotLabel(entry.slot)}·${entry.title}`.slice(0, 32);
}

/**
 * 原子插入托盘：先全部预载成功，再在一次事务里提交图片与提示词节点。
 * 任一图片失败时抛出明确错误，画布不写入。
 */
export async function insertTray(
    canvas: PluginCanvas,
    center: Position,
    tray: TrayState,
    options: InsertTrayOptions = {},
): Promise<{ nodeIds: string[] }> {
    const entries = trayEntries(tray);
    if (!entries.length) throw new Error("托盘为空，请先加入姿势或参考条目。");

    const signal = options.signal ?? canvas.signal;
    signal.throwIfAborted();

    const prepared = await Promise.all(entries.map(async (entry): Promise<InsertImageInput> => {
        signal.throwIfAborted();
        try {
            const size = await preloadImage(imageUrl(entry.original), signal);
            return { entry, naturalWidth: size.width, naturalHeight: size.height };
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(`无法加载「${slotLabel(entry.slot)}·${entry.title}」：${reason}`);
        }
    }));
    signal.throwIfAborted();

    const layout = computeInsertLayout(prepared, center);
    const promptText = (options.prompt ?? trayText(tray)).trim();

    const imageNodes: CanvasNodeData[] = prepared.map((input, index) => {
        const rect = layout.images[index];
        return {
            id: crypto.randomUUID(),
            type: REFERENCE_NODE_TYPE,
            title: imageTitle(input.entry),
            position: { x: rect.x, y: rect.y },
            width: rect.width,
            height: rect.height,
            metadata: {
                url: input.entry.original,
                name: input.entry.title,
                slot: slotLabel(input.entry.slot),
                naturalWidth: input.naturalWidth,
                naturalHeight: input.naturalHeight,
                status: "success",
            },
        };
    });

    const textNode: CanvasNodeData | null = promptText && layout.text ? {
        id: crypto.randomUUID(),
        type: "text",
        title: "参考配方提示词",
        position: { x: layout.text.x, y: layout.text.y },
        width: layout.text.width,
        height: layout.text.height,
        metadata: { content: promptText, status: "success" },
    } : null;

    const nodes = textNode ? [...imageNodes, textNode] : imageNodes;
    const ops: CanvasDocumentOp[] = nodes.map((node) => ({ type: "add_node", node }));

    // 连线兜底：目标必须存在且不是 group（落点 helper 已排除，这里防绕过 helper 的直接调用）。
    let connectToNodeId = options.connectToNodeId;
    if (connectToNodeId) {
        const target = canvas.getNodes().find((node) => node.id === connectToNodeId);
        if (!target || target.type === "group") connectToNodeId = undefined;
    }
    if (connectToNodeId) {
        for (const node of imageNodes) {
            ops.push({
                type: "connect_nodes",
                connection: { id: crypto.randomUUID(), fromNodeId: node.id, toNodeId: connectToNodeId },
            });
        }
    }

    const selection = textNode
        ? { nodeIds: [textNode.id], connectionId: null }
        : { nodeIds: imageNodes.map((node) => node.id), connectionId: null };

    await canvas.transact(ops, { selection, signal });
    return { nodeIds: nodes.map((node) => node.id) };
}

/** 插入作者提示词文本节点，同样走一次事务。 */
export async function insertPrompt(
    canvas: PluginCanvas,
    center: Position,
    text: string,
    title = "作者提示词",
    options: { signal?: AbortSignal } = {},
): Promise<{ nodeIds: string[] }> {
    const content = text.trim();
    if (!content) throw new Error("提示词为空，未插入文本节点。");
    const signal = options.signal ?? canvas.signal;
    signal.throwIfAborted();

    const id = crypto.randomUUID();
    const node: CanvasNodeData = {
        id,
        type: "text",
        title: title.slice(0, 32),
        position: { x: center.x - INSERT_TEXT_WIDTH / 2, y: center.y - INSERT_TEXT_HEIGHT / 2 },
        width: INSERT_TEXT_WIDTH,
        height: INSERT_TEXT_HEIGHT,
        metadata: { content, status: "success" },
    };
    await canvas.transact([{ type: "add_node", node }], { selection: { nodeIds: [id], connectionId: null }, signal });
    return { nodeIds: [id] };
}
