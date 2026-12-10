import type {
    CollectionId,
    CollectionMeta,
    PoseAngleKey,
    PoseFiltersValue,
    PoseGroup,
    PoseItem,
    PromptTemplate,
    RefImage,
    RefItem,
    TrayEntry,
    TraySlot,
    TrayState,
} from "../types";
import { collectionLoaders } from "../data/collections/loaders";
import collectionsJson from "../data/collections/index.json";
import promptJson from "../data/prompts.json";
import metaJson from "../data/meta.json";
import { TRAY_SLOTS } from "./tray-slots";
import { ALL, POSE_ANGLES } from "../components/helpers";
import type { RefFiltersValue } from "../components/reference";

export type DataMeta = {
    generatedAt: string;
    gallery: number;
    collections: number;
    prompts: number;
    sources: Record<string, string>;
};

export const dataMeta = metaJson as DataMeta;
export const collectionList = collectionsJson as unknown as CollectionMeta[];
export const COLLECTION_IDS = collectionList.map((collection) => collection.id);
export const prompts = promptJson as unknown as PromptTemplate[];

// ---------------------------------------------------------------------------
// 数据加载：图集与参考集合都按需动态加载，模块级缓存保证页面与侧栏共用一次。
// ---------------------------------------------------------------------------

let galleryCache: PoseItem[] | null = null;
let galleryPromise: Promise<PoseItem[]> | null = null;
const collectionCache = new Map<CollectionId, Promise<RefItem[]>>();

/** 返回已加载的姿势；未加载时返回 null，供相邻分类函数取默认值。 */
export function loadedPoses(): PoseItem[] | null {
    return galleryCache;
}

export function loadGallery(): Promise<PoseItem[]> {
    if (galleryCache) return Promise.resolve(galleryCache);
    if (!galleryPromise) {
        galleryPromise = import("../data/gallery.json")
            .then((module) => {
                galleryCache = module.default as unknown as PoseItem[];
                return galleryCache;
            })
            .catch((error) => {
                // 失败时清掉 promise，重试才能真的重新请求。
                galleryPromise = null;
                throw error;
            });
    }
    return galleryPromise;
}

export function loadCollection(id: CollectionId): Promise<RefItem[]> {
    const cached = collectionCache.get(id);
    if (cached) return cached;
    const loader = collectionLoaders[id];
    if (!loader) return Promise.reject(new Error(`未知的参考集合：${id}`));
    const pending = loader().catch((error) => {
        collectionCache.delete(id);
        throw error;
    });
    collectionCache.set(id, pending);
    return pending;
}

export function collectionTitle(id: CollectionId): string {
    return collectionList.find((collection) => collection.id === id)?.title ?? id;
}

// ---------------------------------------------------------------------------
// 筛选：组件是纯受控 UI，过滤规则集中在容器层。
// ---------------------------------------------------------------------------

/** 视角固定顺序：正面 / 斜侧 / 侧面 / 俯视 / 仰视，与 POSE_ANGLES 同源。 */
const ANGLE_ORDER = new Map<PoseAngleKey, number>(POSE_ANGLES.map((angle, index) => [angle.value, index]));

function sortAngles(items: PoseItem[]): PoseItem[] {
    return [...items].sort((left, right) =>
        (ANGLE_ORDER.get(left.angleKey) ?? ANGLE_ORDER.size) - (ANGLE_ORDER.get(right.angleKey) ?? ANGLE_ORDER.size));
}

/**
 * 先按条目级条件（关键词 / 体系 / 分类 / L 级）筛选，再按 group 聚合成组。
 * 组内视角按固定视角顺序排序；组名取 front（或第一个）条目的名称，
 * family / category / tier 取组内首项。组顺序保持数据里的首次出现顺序。
 */
export function groupPoses(poses: PoseItem[], filters: PoseFiltersValue): PoseGroup[] {
    const keyword = filters.keyword.trim().toLowerCase();
    const matched = poses.filter((item) => {
        if (keyword) {
            // search 字段是无分隔拼接（体系+分类+名称+角度），补上空格分隔的原始字段以支持跨字段关键词。
            const haystack = `${item.name} ${item.family} ${item.category} ${item.search}`.toLowerCase();
            if (!haystack.includes(keyword)) return false;
        }
        if (filters.family !== ALL && item.family !== filters.family) return false;
        if (filters.category !== ALL && item.category !== filters.category) return false;
        if (filters.tiers.length && !filters.tiers.includes(item.tier)) return false;
        return true;
    });

    const buckets = new Map<string, PoseItem[]>();
    for (const item of matched) {
        const bucket = buckets.get(item.group);
        if (bucket) bucket.push(item);
        else buckets.set(item.group, [item]);
    }

    const groups: PoseGroup[] = [];
    for (const [id, items] of buckets) {
        const angles = sortAngles(items);
        const cover = angles.find((item) => item.angleKey === "front") ?? angles[0];
        const first = items[0];
        groups.push({
            id,
            name: cover.name,
            family: first.family,
            category: first.category,
            tier: first.tier,
            angles,
        });
    }
    return groups;
}

/** 整组全部视角（不受筛选影响），供详情内切换视角；顺序与 groupPoses 一致。 */
export function poseGroupAngles(poses: PoseItem[], groupId: string): PoseItem[] {
    return sortAngles(poses.filter((item) => item.group === groupId));
}

export function filterRefs(items: RefItem[], filters: RefFiltersValue): RefItem[] {
    const keyword = filters.keyword.trim().toLowerCase();
    return items.filter((item) => {
        if (keyword) {
            const haystack = [item.title, item.zh, item.en, item.ja, item.category, ...(item.tags ?? [])]
                .filter((part): part is string => Boolean(part))
                .join(" ")
                .toLowerCase();
            if (!haystack.includes(keyword)) return false;
        }
        if (filters.category !== ALL && item.category !== filters.category) return false;
        if (filters.tag !== ALL && !(item.tags ?? []).includes(filters.tag)) return false;
        return true;
    });
}

export function poseFamilies(poses: PoseItem[] = galleryCache ?? []): string[] {
    return unique(poses.map((item) => item.family));
}

export function poseCategories(family?: string, poses: PoseItem[] = galleryCache ?? []): string[] {
    return unique(poses.filter((item) => !family || item.family === family).map((item) => item.category));
}

export function refCategories(items: RefItem[]): string[] {
    return unique(items.map((item) => item.category).filter((value): value is string => Boolean(value)));
}

export function refTags(items: RefItem[]): string[] {
    return unique(items.flatMap((item) => item.tags ?? []));
}

function unique(values: string[]): string[] {
    return [...new Set(values)];
}

// ---------------------------------------------------------------------------
// 托盘条目与文本
// ---------------------------------------------------------------------------

export function refSlotOf(collection: CollectionId): TraySlot {
    // 集合 id 与托盘槽位一一对应，转换只用于收窄类型。
    return collection as TraySlot;
}

export function slotLabel(slot: TraySlot): string {
    return TRAY_SLOTS.find((item) => item.slot === slot)?.label ?? slot;
}

/** 参考条目取英文描述，其次中文，最后标题；不做额外翻译。 */
export function refText(item: RefItem): string {
    return (item.en ?? "").trim() || (item.zh ?? "").trim() || item.title;
}

/** 姿势文本固定为「名称（角度）」。 */
export function poseText(item: PoseItem): string {
    return `${item.name}（${item.angle}）`;
}

/** 托盘行文本固定为「槽位标签: 条目文本」。 */
export function trayLine(slot: TraySlot, text: string): string {
    return `${slotLabel(slot)}: ${text}`;
}

/** 按固定槽位顺序拼接托盘提示词，空行不参与。 */
export function trayText(tray: TrayState): string {
    return TRAY_SLOTS
        .map(({ slot }) => tray[slot])
        .filter((entry): entry is TrayEntry => Boolean(entry?.text.trim()))
        .map((entry) => entry.text.trim())
        .join("\n");
}

/** 只拷贝契约字段，避免把 UI 临时状态带进存储。 */
export function toTrayEntry(entry: TrayEntry): TrayEntry {
    return {
        slot: entry.slot,
        source: entry.source,
        id: entry.id,
        title: entry.title,
        thumb: entry.thumb,
        original: entry.original,
        text: entry.text,
    };
}

export function buildTrayEntry(kind: "pose", item: PoseItem): TrayEntry;
export function buildTrayEntry(kind: "ref", item: RefItem, angleIndex?: number): TrayEntry;
export function buildTrayEntry(kind: "pose" | "ref", item: PoseItem | RefItem, angleIndex = 0): TrayEntry {
    if (kind === "pose") {
        const pose = item as PoseItem;
        const text = poseText(pose);
        return toTrayEntry({
            slot: "pose",
            source: "pose",
            id: pose.id,
            title: pose.name,
            thumb: pose.thumb,
            original: pose.image,
            text: trayLine("pose", text),
        });
    }
    const ref = item as RefItem;
    const slot = refSlotOf(ref.collection);
    const image: RefImage = ref.angles?.[angleIndex] ?? ref.images;
    const text = refText(ref);
    return toTrayEntry({
        slot,
        source: "ref",
        id: ref.id,
        title: ref.title,
        thumb: image.thumb,
        original: image.original,
        text: trayLine(slot, text),
    });
}
