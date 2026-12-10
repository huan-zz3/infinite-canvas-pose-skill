import { useId, useState } from "react";
import { Check, ChevronUp, Copy, Sparkles, X } from "lucide-react";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { TRAY_SLOTS } from "../lib/tray-slots";
import type { TrayEntry, TraySlot, TrayState } from "../types";
import { useCopyFeedback } from "./helpers";
import { Media } from "./media";

/** 槽位定义在 lib/tray-slots，这里转发一次，兼容仍从组件目录取常量的调用方。 */
export { TRAY_SLOTS } from "../lib/tray-slots";

/**
 * 与 lib/data.ts 的 trayText 等价：按固定槽位顺序拼接条目文本。
 * 不直接引用它是因为 data.ts 依赖槽位常量，反向引用会形成模块循环。
 * 两处逻辑（含分隔符 "\n"）必须保持同步。
 */
export function trayPromptText(tray: TrayState): string {
    return TRAY_SLOTS
        .map(({ slot }) => tray[slot])
        .filter((entry): entry is TrayEntry => Boolean(entry?.text?.trim()))
        .map((entry) => entry.text.trim())
        .join("\n");
}

export type TrayDockProps = {
    tray: TrayState;
    onRemove: (slot: TraySlot) => void;
    onClear: () => void;
    onInsert: () => void;
    insertBusy?: boolean;
    insertDisabled?: boolean;
    hint?: string;
};

/**
 * 侧栏底部托盘：收起时只占一行，展开后在侧栏内向上升起抽屉。
 * 抽屉最多 11 行（每个槽位一行），空槽不渲染，避免一排死条目。
 */
export function TrayDock({ tray, onRemove, onClear, onInsert, insertBusy, insertDisabled, hint }: TrayDockProps) {
    const [open, setOpen] = useState(false);
    const drawerId = useId();
    const entries = TRAY_SLOTS
        .map(({ slot, label }) => ({ slot, label, entry: tray[slot] }))
        .filter((item): item is { slot: TraySlot; label: string; entry: TrayEntry } => Boolean(item.entry));
    const text = trayPromptText(tray);
    const { copy, label, copied } = useCopyFeedback();
    const empty = entries.length === 0;

    return <section className="pose-dock" data-open={open || undefined} aria-label="配方托盘">
        {open ? <div className="pose-dock-drawer" id={drawerId}>
            <div className="pose-tray-head">
                <div className="pose-tray-heading">
                    <h2 className="pose-tray-title">配方托盘</h2>
                    <p className="pose-tray-count">已选 <strong>{entries.length}</strong> / {TRAY_SLOTS.length} 项</p>
                </div>
                {empty ? null : <Button type="button" variant="ghost" size="xs" className="pose-tray-clear" onClick={onClear}>清空</Button>}
            </div>
            {empty
                ? <p className="pose-tray-hint">还没有选择条目。在详情里点「加入托盘」，再回来一次插入。</p>
                : <ul className="pose-tray-list">
                    {entries.map(({ slot, label: slotLabel, entry }) => <li key={slot} className="pose-tray-row">
                        <span className="pose-tray-thumb">
                            <Media src={entry.thumb} alt={entry.title} compact />
                        </span>
                        <span className="pose-tray-copy">
                            <span className="pose-tray-name" title={entry.title}>{entry.title}</span>
                            <span className="pose-tray-source">{slotLabel} · {entry.source === "pose" ? "姿势图集" : "角色参考"}</span>
                        </span>
                        <button type="button" className="pose-tray-remove" onClick={() => onRemove(slot)} aria-label={`移出${slotLabel}：${entry.title}`}>
                            <X aria-hidden="true" />
                        </button>
                    </li>)}
                </ul>}
            {empty ? null : <div className="pose-tray-footer">
                <Button type="button" variant="outline" size="sm" className="pose-tray-action" disabled={!text} onClick={() => void copy("tray", text)}>
                    {copied("tray") ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    {label("tray", "复制提示词")}
                </Button>
            </div>}
        </div> : null}
        <div className="pose-dock-bar">
            <span className="pose-dock-count">已选 <strong>{entries.length}</strong>/{TRAY_SLOTS.length}</span>
            <button
                type="button"
                className="pose-dock-toggle"
                aria-expanded={open}
                aria-controls={open ? drawerId : undefined}
                onClick={() => setOpen((value) => !value)}
            >
                {open ? "收起" : "展开"}
                <ChevronUp aria-hidden="true" />
            </button>
            <Button
                type="button"
                size="sm"
                className="pose-dock-insert"
                disabled={empty || insertDisabled || insertBusy}
                onClick={onInsert}
            >
                <Sparkles aria-hidden="true" />
                {insertBusy ? "插入中…" : "插入到画布"}
            </Button>
        </div>
        {hint ? <p className="pose-dock-hint" role="alert">{hint}</p> : null}
    </section>;
}
