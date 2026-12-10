import { useCallback, useEffect, useRef, useState } from "react";
import type { PoseAngleKey, PoseItem, RefImage, RefItem, Tier } from "../types";

/** 页面 / 画布左侧面板两种容器。 */
export type LibraryVariant = "page" | "sidebar";

/** 三个内容标签。 */
export type LibraryTab = "pose" | "reference" | "prompt";

/** Radix Select 不接受空字符串作为选项值，"全部"用哨兵值。 */
export const ALL = "__all__";

export const POSE_TIERS: readonly Tier[] = ["L0", "L1", "L2", "L3"];

export const POSE_ANGLES: ReadonlyArray<{ value: PoseAngleKey; label: string }> = [
    { value: "front", label: "正面" },
    { value: "diag", label: "斜侧" },
    { value: "side", label: "侧面" },
    { value: "high", label: "俯视" },
    { value: "low", label: "仰视" },
];

const numberFormat = new Intl.NumberFormat("zh-CN");

export function formatCount(value: number | undefined): string {
    return value === undefined ? "—" : numberFormat.format(value);
}

export function cx(...parts: Array<string | false | null | undefined>): string {
    return parts.filter(Boolean).join(" ");
}

/**
 * 双人姿势在契约里没有布尔字段，只能从体系/分类/名称推断。
 * 容器也可以传 isPair 覆盖这个判断。
 */
const PAIR_PATTERN = /双人|情侣|百合|群像|pair|couple/i;

export function isPairPose(item: PoseItem): boolean {
    return PAIR_PATTERN.test(`${item.group} ${item.family} ${item.category} ${item.name} ${item.search}`);
}

/** 姿势没有现成的英文描述，复制默认给名称 + 体系，容器可覆盖。 */
export function defaultPoseCopyText(item: PoseItem): string {
    return [item.name, item.family, item.category, item.angle].filter(Boolean).join(" · ");
}

export function referenceText(item: RefItem, kind: "zh" | "en"): string | undefined {
    const value = kind === "zh" ? item.zh : item.en;
    const text = value?.trim();
    return text && text !== item.title.trim() ? text : undefined;
}

/** 角度条目优先，没有角度时回落到主图。 */
export function primaryImage(item: RefItem): RefImage {
    return item.angles?.[0] ?? item.images;
}

export type CopyStatus = { key: string; ok: boolean };

/** 复制并在按钮上回显结果；失败不假装成功。 */
export function useCopyFeedback(timeoutMs = 1800) {
    const [status, setStatus] = useState<CopyStatus | null>(null);
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => { if (timer.current !== undefined) window.clearTimeout(timer.current); }, []);
    const copy = useCallback(async (key: string, text: string) => {
        if (!text.trim()) return false;
        let ok = true;
        try {
            if (!navigator.clipboard) throw new Error("clipboard unavailable");
            await navigator.clipboard.writeText(text);
        } catch {
            ok = false;
        }
        setStatus({ key, ok });
        if (timer.current !== undefined) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setStatus(null), timeoutMs);
        return ok;
    }, [timeoutMs]);
    const label = (key: string, idle: string, done = "已复制", failed = "复制失败") =>
        status?.key === key ? (status.ok ? done : failed) : idle;
    const copied = (key: string) => status?.key === key && status.ok;
    const failed = (key: string) => status?.key === key && !status.ok;
    return { status, copy, label, copied, failed };
}

const PROMPT_PARAM_FIELDS: ReadonlyArray<{ key: string; label: string }> = [
    { key: "cfg", label: "CFG" },
    { key: "steps", label: "步数" },
    { key: "sampler", label: "采样器" },
    { key: "scheduler", label: "调度器" },
    { key: "seed", label: "种子" },
    { key: "size", label: "尺寸" },
];

/** 参数摘要只显示真实存在的标量值。 */
export function promptParams(params?: Record<string, unknown>): Array<{ key: string; label: string; value: string }> {
    if (!params) return [];
    const entries: Array<{ key: string; label: string; value: string }> = [];
    for (const field of PROMPT_PARAM_FIELDS) {
        const value = params[field.key];
        if (typeof value === "string" || typeof value === "number") {
            const text = String(value).trim();
            if (text) entries.push({ key: field.key, label: field.label, value: text });
        }
    }
    return entries;
}
