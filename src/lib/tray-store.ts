import { useSyncExternalStore } from "react";
import type { PluginContext, PluginStorage } from "@infinite-canvas/plugin-sdk";
import type { TrayEntry, TraySlot, TrayState } from "../types";
import { TRAY_SLOTS } from "../components/tray";
import { toTrayEntry } from "./data";

const TRAY_KEY = "tray.v1";
const SLOT_IDS = new Set<string>(TRAY_SLOTS.map((item) => item.slot));

let state: TrayState = {};
// 本地修改次数，用于避免慢速读取覆盖加载完成前的新选择。
let revision = 0;
let storage: PluginStorage | null = null;
// 页面与侧栏各自持有作用域信号；只要还有一个存活，写回就应继续。
const liveSignals = new Set<AbortSignal>();
let writeQueue: Promise<void> = Promise.resolve();
let hydration: Promise<void> | null = null;

const listeners = new Set<() => void>();

export function getTray(): TrayState {
    return state;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function publish(next: TrayState) {
    state = next;
    revision += 1;
    for (const listener of [...listeners]) listener();
}

export function useTray(): TrayState {
    return useSyncExternalStore(subscribe, getTray, getTray);
}

// ---------------------------------------------------------------------------
// 持久化
// ---------------------------------------------------------------------------

function persist() {
    const client = storage;
    if (!client) {
        // 容器总会在挂载时 hydrate；这里保留可见告警，避免改动看起来已保存。
        console.warn("[infinite-canvas-pose-skill] 托盘存储尚未就绪，本次改动不会持久化。");
        return;
    }
    const snapshot = state;
    writeQueue = writeQueue.then(async () => {
        if (![...liveSignals].some((signal) => !signal.aborted)) {
            console.warn("[infinite-canvas-pose-skill] 插件已停用，跳过托盘写回。");
            return;
        }
        try {
            await client.set(TRAY_KEY, snapshot);
        } catch (error) {
            console.error("[infinite-canvas-pose-skill] 保存托盘失败。", error);
        }
    });
}

function parseSlot(value: unknown): TraySlot | null {
    return typeof value === "string" && SLOT_IDS.has(value) ? value as TraySlot : null;
}

function parseEntry(slot: TraySlot, value: unknown): TrayEntry | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const entry = value as Record<string, unknown>;
    if (entry.slot !== slot) return null;
    if (entry.source !== "pose" && entry.source !== "ref") return null;
    for (const key of ["id", "title", "thumb", "original", "text"] as const) {
        if (typeof entry[key] !== "string") return null;
    }
    if (!(entry.id as string).trim() || !(entry.title as string).trim()) return null;
    return toTrayEntry({
        slot,
        source: entry.source,
        id: entry.id as string,
        title: entry.title as string,
        thumb: entry.thumb as string,
        original: entry.original as string,
        text: entry.text as string,
    });
}

/** 只接受契约里的槽位与条目，其余字段一律丢弃并告警。 */
function parseTray(value: unknown): TrayState {
    if (value === null) return {};
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        console.warn("[infinite-canvas-pose-skill] 托盘数据不是对象，已忽略。");
        return {};
    }
    const next: TrayState = {};
    for (const [key, raw] of Object.entries(value)) {
        const slot = parseSlot(key);
        if (!slot) {
            console.warn(`[infinite-canvas-pose-skill] 托盘包含未知槽位「${key}」，已忽略。`);
            continue;
        }
        const entry = parseEntry(slot, raw);
        if (!entry) {
            console.warn(`[infinite-canvas-pose-skill] 托盘槽位「${key}」的条目结构无效，已忽略。`);
            continue;
        }
        next[slot] = entry;
    }
    return next;
}

/**
 * 页面与画布侧栏共用同一个模块级托盘。
 * 首次调用从插件存储读取；重复调用复用同一次读取，并刷新写入用的存储绑定。
 */
export function hydrateTray(ctx: PluginContext): Promise<void> {
    storage = ctx.storage;
    if (!ctx.signal.aborted && !liveSignals.has(ctx.signal)) {
        liveSignals.add(ctx.signal);
        ctx.signal.addEventListener("abort", () => { liveSignals.delete(ctx.signal); }, { once: true });
    }
    if (hydration) return hydration;
    const startedAt = revision;
    hydration = (async () => {
        try {
            const raw = await ctx.storage.get<unknown>(TRAY_KEY);
            if (ctx.signal.aborted) {
                // 作用域已关闭：允许下次挂载重新读取。
                hydration = null;
                return;
            }
            const stored = parseTray(raw);
            // 读取期间用户已经改过托盘时，以本地改动为准，不覆盖新选择。
            publish(revision === startedAt ? stored : { ...stored, ...state });
        } catch (error) {
            console.error("[infinite-canvas-pose-skill] 读取托盘失败。", error);
            // 允许下次挂载重试。
            hydration = null;
        }
    })();
    return hydration;
}

// ---------------------------------------------------------------------------
// 变更
// ---------------------------------------------------------------------------

export function setTrayEntry(entry: TrayEntry) {
    publish({ ...state, [entry.slot]: toTrayEntry(entry) });
    persist();
}

export function removeTrayEntry(slot: TraySlot) {
    if (!state[slot]) return;
    const next = { ...state };
    delete next[slot];
    publish(next);
    persist();
}

export function clearTray() {
    if (Object.keys(state).length === 0) return;
    publish({});
    persist();
}
