import { useSyncExternalStore } from "react";
import type { PluginContext } from "@infinite-canvas/plugin-sdk";

/** 与设置页共用的存储键；值为代理前缀字符串，空字符串表示关闭。 */
export const IMAGE_PROXY_KEY = "image-proxy.v1";

let prefix = "";

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function getSnapshot(): string {
    return prefix;
}

function publish(next: string) {
    prefix = next;
    for (const listener of [...listeners]) listener();
}

function isHttpUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

/** 读取已保存的代理前缀；非法值忽略并告警。 */
export async function hydrateImageProxy(ctx: PluginContext): Promise<void> {
    try {
        const raw = await ctx.storage.get<unknown>(IMAGE_PROXY_KEY);
        if (raw === null || raw === undefined) return;
        if (typeof raw !== "string") {
            console.warn("[infinite-canvas-pose-skill] 图片代理设置不是字符串，已忽略。");
            return;
        }
        const value = raw.trim();
        if (value && !isHttpUrl(value)) {
            console.warn(`[infinite-canvas-pose-skill] 图片代理地址必须是合法的 http:// 或 https:// 地址，已忽略：${raw}`);
            return;
        }
        publish(value);
    } catch (error) {
        console.error("[infinite-canvas-pose-skill] 读取图片代理设置失败。", error);
    }
}

/**
 * 保存代理前缀。空字符串表示关闭。
 * 存储写入失败时保留本会话状态，并记录错误。
 */
export function setImageProxy(ctx: PluginContext, next: string): void {
    const value = next.trim();
    if (value && !isHttpUrl(value)) {
        console.warn(`[infinite-canvas-pose-skill] 图片代理地址必须是合法的 http:// 或 https:// 地址，已忽略：${next}`);
        return;
    }
    publish(value);
    void ctx.storage.set(IMAGE_PROXY_KEY, value).catch((error) => {
        console.error("[infinite-canvas-pose-skill] 保存图片代理设置失败，本次会话仍使用该地址。", error);
    });
}

/** 仅对 http(s) 绝对地址拼接代理前缀；未启用或非绝对地址时原样返回。 */
export function imageUrl(url: string): string {
    if (!prefix || !isHttpUrl(url)) return url;
    return `${prefix}${encodeURIComponent(url)}`;
}

/** 当前代理前缀，供设置页展示。 */
export function useImageProxy(): string {
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
