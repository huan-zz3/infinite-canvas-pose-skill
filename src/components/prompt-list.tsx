import { useState } from "react";
import { Check, ChevronDown, Copy, FileText, Plus } from "lucide-react";
import { Badge } from "@infinite-canvas/plugin-sdk/ui/badge";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import type { PromptTemplate } from "../types";
import { cx, promptParams, useCopyFeedback, type LibraryVariant } from "./helpers";

/** 配方模板动作：复制原文，侧栏额外允许插入文本节点。 */
export type PromptAction = {
    item: PromptTemplate;
    text: string;
};

export type PromptListProps = {
    items: PromptTemplate[];
    variant: LibraryVariant;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    /** 页面只复制；侧栏可插入文本节点。 */
    onInsertText?: (action: PromptAction) => void;
    insertDisabled?: boolean;
    insertBusy?: boolean;
    /** 可选：交给容器记录托盘。 */
    onAddToTray?: (action: PromptAction) => void;
    isInTray?: (item: PromptTemplate) => boolean;
};

export function PromptList({ items, variant, loading, error, onRetry, onInsertText, insertDisabled, insertBusy, onAddToTray, isInTray }: PromptListProps) {
    if (loading) return <PromptSkeleton />;
    if (error) return <div className="pose-error" role="alert">
        <p className="pose-error-text">{error}</p>
        {onRetry ? <button type="button" className="pose-error-retry" onClick={onRetry}>重试</button> : null}
    </div>;
    if (!items.length) return <div className="pose-empty">
        <p className="pose-empty-title">暂无配方模板</p>
        <p className="pose-empty-hint">作者提示词会显示在这里。</p>
    </div>;
    return <ul className="pose-prompt-list">
        {items.map((item) => <PromptCard
            key={item.id}
            item={item}
            variant={variant}
            onInsertText={onInsertText}
            insertDisabled={insertDisabled}
            insertBusy={insertBusy}
            onAddToTray={onAddToTray}
            inTray={isInTray?.(item) ?? false}
        />)}
    </ul>;
}

function PromptCard({ item, variant, onInsertText, insertDisabled, insertBusy, onAddToTray, inTray }: {
    item: PromptTemplate;
    variant: LibraryVariant;
    onInsertText?: (action: PromptAction) => void;
    insertDisabled?: boolean;
    insertBusy?: boolean;
    onAddToTray?: (action: PromptAction) => void;
    inTray: boolean;
}) {
    const [open, setOpen] = useState(false);
    const { copy, label, copied } = useCopyFeedback();
    const params = promptParams(item.params);
    const action: PromptAction = { item, text: item.prompt };
    // 完整 prompt 很长，默认收起。

    return <li className="pose-prompt">
        <div className="pose-prompt-head">
            <div className="pose-prompt-heading">
                <h2 className="pose-prompt-title" title={item.title}>{item.title}</h2>
                {params.length ? <div className="pose-prompt-params">
                    {params.map((param) => <Badge key={param.key} variant="outline" className="pose-param">
                        <span className="pose-param-label">{param.label}</span>
                        <span className="pose-param-value">{param.value}</span>
                    </Badge>)}
                </div> : null}
            </div>
            {item.note ? <p className="pose-prompt-note">{item.note}</p> : null}
        </div>
        <div className="pose-prompt-actions">
            <Button type="button" variant="outline" size="xs" onClick={() => void copy("prompt", item.prompt)}>
                {copied("prompt") ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {label("prompt", "复制提示词")}
            </Button>
            {onAddToTray ? <Button type="button" variant="ghost" size="xs" data-active={inTray || undefined} onClick={() => onAddToTray(action)}>
                {inTray ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {inTray ? "已加入托盘" : "加入托盘"}
            </Button> : null}
            {variant === "sidebar" && onInsertText ? <Button type="button" size="xs" disabled={insertDisabled || insertBusy} onClick={() => onInsertText(action)}>
                <FileText aria-hidden="true" />
                {insertBusy ? "插入中…" : "插入文本节点"}
            </Button> : null}
        </div>
        <div className="pose-prompt-body">
            <button type="button" className="pose-prompt-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
                <ChevronDown aria-hidden="true" className={cx("pose-prompt-chevron", open && "pose-prompt-chevron-open")} />
                {open ? "收起完整提示词" : "展开完整提示词"}
                <span className="pose-prompt-length">{item.prompt.length} 字符</span>
            </button>
            {open ? <pre className="pose-prompt-code">{item.prompt}</pre> : null}
        </div>
    </li>;
}

export function PromptSkeleton({ count = 3 }: { count?: number }) {
    return <ul className="pose-prompt-list" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => <li key={index} className="pose-prompt pose-prompt-skeleton">
            <div className="pose-skeleton pose-skeleton-line" />
            <div className="pose-skeleton pose-skeleton-line pose-skeleton-line-short" />
            <div className="pose-skeleton pose-skeleton-block" />
        </li>)}
    </ul>;
}

