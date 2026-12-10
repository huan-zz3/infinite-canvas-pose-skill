import type { CanvasDocumentOp, CanvasNodeData, PluginCanvas, Position } from "@infinite-canvas/plugin-sdk";
import type { TrayEntry, TrayState } from "../types";
import { TRAY_SLOTS } from "../components/tray";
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

/** 预载图片取得原始尺寸；10 秒超时，错误信息带地址片段。 */
export function preloadImage(url: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        if (!url.trim()) {
            reject(new Error("图片地址为空。"));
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
            action();
        };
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

export type InsertTrayOptions = {
    signal?: AbortSignal;
    /** 覆盖默认的托盘拼接文本，用于 Agent 带入额外提示词。 */
    prompt?: string;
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
            const size = await preloadImage(imageUrl(entry.original));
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
