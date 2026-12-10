import { Check, Copy, Sparkles, X } from "lucide-react";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import type { TrayEntry, TraySlot, TrayState } from "../types";
import { useCopyFeedback, type LibraryVariant } from "./helpers";
import { Media } from "./media";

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

export type TrayPanelProps = {
    tray: TrayState;
    variant?: LibraryVariant;
    /** 页面上的只读摘要不渲染移出与插入。 */
    readOnly?: boolean;
    onRemove?: (slot: TraySlot) => void;
    onClear?: () => void;
    /** 仅侧栏：提交插入事务。 */
    onInsert?: () => void;
    insertBusy?: boolean;
    insertDisabled?: boolean;
    /** 覆盖默认的按行拼接结果。 */
    promptText?: string;
    hint?: string;
};

/**
 * 与 lib/data.ts 的 trayText 等价：按固定槽位顺序拼接条目文本。
 * 不直接引用它是因为 data.ts 依赖本文件的 TRAY_SLOTS，反向引用会形成模块循环。
 * 两处逻辑（含分隔符 "\n"）必须保持同步。
 */
export function trayPromptText(tray: TrayState): string {
    return TRAY_SLOTS
        .map(({ slot }) => tray[slot])
        .filter((entry): entry is TrayEntry => Boolean(entry?.text?.trim()))
        .map((entry) => entry.text.trim())
        .join("\n");
}

export function TrayPanel({ tray, variant = "sidebar", readOnly, onRemove, onClear, onInsert, insertBusy, insertDisabled, promptText, hint }: TrayPanelProps) {
    const entries = TRAY_SLOTS.map((slot) => ({ ...slot, entry: tray[slot.slot] }));
    const filled = entries.filter((item) => item.entry);
    const text = promptText ?? trayPromptText(tray);
    const { copy, label, copied } = useCopyFeedback();
    const sidebar = variant === "sidebar" && !readOnly;

    if (readOnly) return <aside className="pose-tray pose-tray-readonly" aria-label="已选配方">
        <div className="pose-tray-head">
            <div className="pose-tray-heading">
                <h2 className="pose-tray-title">已选配方</h2>
                <p className="pose-tray-count">已选 <strong>{filled.length}</strong> / {TRAY_SLOTS.length} 项</p>
            </div>
        </div>
        {filled.length
            ? <ul className="pose-tray-chips">
                {filled.map(({ slot, label: slotLabel, entry }) => <li key={slot} className="pose-tray-chip" title={entry!.title}>
                    <span className="pose-tray-chip-thumb"><Media src={entry!.thumb} alt={entry!.title} compact /></span>
                    <span className="pose-tray-chip-label">{slotLabel}</span>
                    <span className="pose-tray-chip-title">{entry!.title}</span>
                </li>)}
            </ul>
            : <p className="pose-tray-hint">还没有选择条目。在详情页点「加入托盘」，再到画布左侧标签里插入。</p>}
    </aside>;

    return <aside className="pose-tray" aria-label="配方托盘">
        <div className="pose-tray-head">
            <div className="pose-tray-heading">
                <h2 className="pose-tray-title">配方托盘</h2>
                <p className="pose-tray-count">已选 <strong>{filled.length}</strong> / {TRAY_SLOTS.length} 项</p>
            </div>
            {filled.length && onClear ? <Button type="button" variant="ghost" size="xs" className="pose-tray-clear" onClick={onClear}>清空</Button> : null}
        </div>
        {filled.length ? <ul className="pose-tray-list">
            {filled.map(({ slot, label: slotLabel, entry }) => <li key={slot} className="pose-tray-row">
                <span className="pose-tray-thumb">
                    <Media src={entry!.thumb} alt={entry!.title} compact />
                </span>
                <span className="pose-tray-copy">
                    <span className="pose-tray-name" title={entry!.title}>{entry!.title}</span>
                    <span className="pose-tray-source">{slotLabel} · {entry!.source === "pose" ? "姿势图集" : "角色参考"}</span>
                </span>
                {onRemove ? <button type="button" className="pose-tray-remove" onClick={() => onRemove(slot)} aria-label={`移出${slotLabel}：${entry!.title}`}>
                    <X aria-hidden="true" />
                </button> : null}
            </li>)}
        </ul> : null}
        {!filled.length ? <p className="pose-tray-hint">{hint ?? "从图库选择条目加入配方。插入后会生成参考图节点与提示词文本节点。"}</p> : null}
        {filled.length ? <div className="pose-tray-footer">
            <Button type="button" variant="outline" size="sm" className="pose-tray-action" disabled={!text} onClick={() => void copy("tray", text)}>
                {copied("tray") ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {label("tray", "复制提示词")}
            </Button>
            {sidebar && onInsert ? <Button type="button" size="sm" className="pose-tray-action" disabled={insertDisabled || insertBusy} onClick={onInsert}>
                <Sparkles aria-hidden="true" />
                {insertBusy ? "插入中…" : "插入到画布"}
            </Button> : null}
        </div> : null}
        {sidebar ? <p className="pose-tray-note">插入会在画布上生成参考图节点与提示词文本节点，一次提交。</p> : null}
    </aside>;
}
