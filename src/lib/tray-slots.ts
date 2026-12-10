import type { TraySlot } from "../types";

/** 固定顺序，与 UI 文案一一对应。 */
export const TRAY_SLOTS: ReadonlyArray<{ slot: TraySlot; label: string }> = [
    { slot: "portrait", label: "人像" },
    { slot: "costume", label: "服装" },
    { slot: "anime", label: "动画服装" },
    { slot: "dynasty", label: "历代服饰" },
    { slot: "hair", label: "发型" },
    { slot: "expression", label: "表情" },
    { slot: "pose", label: "姿势" },
    { slot: "scene", label: "场景" },
    { slot: "light", label: "光影" },
    { slot: "prop", label: "道具" },
    { slot: "furniture", label: "家具" },
];