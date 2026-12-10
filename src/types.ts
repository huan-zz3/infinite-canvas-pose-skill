/** Radix Select 不接受空字符串作为选项值，"全部"用哨兵值。 */
export const ALL = "__all__";

export type Tier = "L0" | "L1" | "L2" | "L3";
export type PoseAngleKey = "front" | "diag" | "side" | "high" | "low";

export type PoseItem = {
    id: string;
    group: string;
    name: string;
    family: string;
    category: string;
    angle: string;
    angleKey: PoseAngleKey;
    search: string;
    tier: Tier;
    thumb: string;
    image: string;
};

/** 同一姿势的多个视角合并成一个组；angles[0] 约定为封面候选。 */
export type PoseGroup = {
    id: string;
    name: string;
    family: string;
    category: string;
    tier: Tier;
    angles: PoseItem[];
};

/** 姿势图集筛选：角度不再参与筛选，视角在卡片与详情内切换。 */
export type PoseFiltersValue = {
    keyword: string;
    family: string;
    category: string;
    tiers: Tier[];
};

export const EMPTY_POSE_FILTERS: PoseFiltersValue = { keyword: "", family: ALL, category: ALL, tiers: [] };

export type CollectionId = "portrait" | "costume" | "anime" | "dynasty" | "expression" | "hair" | "scene" | "light" | "prop" | "furniture";

export type RefImage = { label?: string; labelEn?: string; thumb: string; original: string };

export type RefItem = {
    id: string;
    collection: CollectionId;
    title: string;
    zh?: string;
    en?: string;
    ja?: string;
    category?: string;
    tags?: string[];
    images: RefImage;
    angles?: RefImage[];
};

export type CollectionMeta = { id: CollectionId; title: string; count: number };

export type PromptTemplate = {
    id: string;
    title: string;
    note?: string;
    params?: Record<string, unknown>;
    prompt: string;
};

// 集合 id 与托盘槽位一一对应，托盘额外多一个「姿势」槽。
export type TraySlot = CollectionId | "pose";

export type TrayEntry = {
    slot: TraySlot;
    source: "pose" | "ref";
    id: string;
    title: string;
    thumb: string;
    original: string;
    text: string;
};

export type TrayState = Partial<Record<TraySlot, TrayEntry>>;
