import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Copy, Image as ImageIcon, Layers, Plus, Sparkles, X } from "lucide-react";
import { Badge } from "@infinite-canvas/plugin-sdk/ui/badge";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import type { PoseItem, RefImage, RefItem } from "../types";
import { cx, defaultPoseCopyText, isPairPose, referenceText, useCopyFeedback, type LibraryVariant } from "./helpers";
import { Media } from "./media";

/** 详情里“加入托盘 / 插入”抛给容器的动作，容器负责映射成托盘条目与画布事务。 */
export type DetailAction =
    | { kind: "pose"; item: PoseItem; image: string }
    | { kind: "ref"; item: RefItem; image: RefImage; imageIndex: number; angleLabel?: string };

export type DetailData =
    | { kind: "pose"; item: PoseItem }
    | { kind: "ref"; item: RefItem; collectionTitle?: string };

export type LibraryDetailProps = {
    detail: DetailData;
    variant: LibraryVariant;
    onClose: () => void;
    /** 复制内容可覆盖；默认用姿势名称或参考条目描述。 */
    copyText?: (detail: DetailData) => string;
    /** 页面与侧栏都可用。 */
    onAddToTray?: (action: DetailAction) => void;
    /** 仅侧栏调用；页面层不传即不渲染插入按钮。 */
    onInsert?: (action: DetailAction) => void;
    /** 已加入同一槽时高亮状态。 */
    addedToTray?: boolean;
    /** 插入按钮的 loading / 禁用由容器给出。 */
    insertDisabled?: boolean;
    insertBusy?: boolean;
};

function copyTextFor(detail: DetailData): string {
    if (detail.kind === "pose") return defaultPoseCopyText(detail.item);
    return [detail.item.title, referenceText(detail.item, "zh"), referenceText(detail.item, "en")].filter(Boolean).join("\n");
}

export function LibraryDetail(props: LibraryDetailProps) {
    if (props.detail.kind === "pose") return <PoseDetail {...props} detail={props.detail} />;
    return <RefDetail {...props} detail={props.detail} />;
}

function DetailShell({ variant, title, subtitle, onClose, children, footer }: {
    variant: LibraryVariant;
    title: string;
    subtitle?: string;
    onClose: () => void;
    children: ReactNode;
    footer: ReactNode;
}) {
    const closeRef = useRef<HTMLButtonElement>(null);

    // Esc 关闭详情；页面内嵌面板与侧栏钻取都适用。
    // 不拦截事件冒泡，宿主自己的 Esc 处理仍可生效。
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    // 把焦点收到关闭按钮上，preventScroll 避免打开详情时页面自己跳。
    useEffect(() => {
        if (variant === "page") closeRef.current?.focus({ preventScroll: true });
    }, [variant]);

    return <section className={cx("pose-detail", `pose-detail-${variant}`)} aria-label={`${title} 详情`}>
        <header className="pose-detail-header">
            <div className="pose-detail-heading">
                <p className="pose-detail-eyebrow">{subtitle ?? "条目详情"}</p>
                <h2 className="pose-detail-title" title={title}>{title}</h2>
            </div>
            <button ref={closeRef} type="button" className="pose-detail-close" onClick={onClose} aria-label={variant === "page" ? "关闭详情" : "返回图集"}>
                {variant === "page" ? <X aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}
            </button>
        </header>
        <div className="pose-detail-body">{children}</div>
        <footer className="pose-detail-footer">{footer}</footer>
    </section>;
}

function PoseDetail({ detail, variant, onClose, copyText, onAddToTray, onInsert, addedToTray, insertDisabled, insertBusy }: LibraryDetailProps & { detail: { kind: "pose"; item: PoseItem } }) {
    const { item } = detail;
    const [mode, setMode] = useState<"thumb" | "original">("thumb");
    const { copy, label, copied } = useCopyFeedback();
    useEffect(() => { setMode("thumb"); }, [item.id]);

    const pair = isPairPose(item);
    const src = mode === "original" ? item.image : item.thumb;
    const action: DetailAction = { kind: "pose", item, image: src };
    const text = copyText ? copyText(detail) : copyTextFor(detail);

    return <DetailShell
        variant={variant}
        title={item.name}
        subtitle={`${item.family} · ${item.category}`}
        onClose={onClose}
        footer={<>
            <Button type="button" variant="outline" size="sm" className="pose-detail-action" onClick={() => void copy("copy", text)}>
                {copied("copy") ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {label("copy", "复制")}
            </Button>
            {onAddToTray ? <Button type="button" size="sm" className="pose-detail-action" data-active={addedToTray || undefined} variant={addedToTray ? "secondary" : "default"} onClick={() => onAddToTray(action)}>
                {addedToTray ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {addedToTray ? "已在托盘" : "加入托盘"}
            </Button> : null}
            {variant === "sidebar" && onInsert ? <Button type="button" size="sm" className="pose-detail-action" disabled={insertDisabled || insertBusy} onClick={() => onInsert(action)}>
                <Sparkles aria-hidden="true" />
                {insertBusy ? "插入中…" : "插入画布"}
            </Button> : null}
        </>}
    >
        <div className="pose-detail-media">
            <Media src={src} alt={item.name} fit="contain" eager className="pose-detail-image" />
            <div className="pose-detail-media-bar">
                <div className="pose-segmented" role="group" aria-label="图片尺寸">
                    <button type="button" className="pose-segmented-item" aria-pressed={mode === "thumb"} onClick={() => setMode("thumb")}>
                        <ImageIcon aria-hidden="true" />缩略图
                    </button>
                    <button type="button" className="pose-segmented-item" aria-pressed={mode === "original"} onClick={() => setMode("original")}>
                        <Layers aria-hidden="true" />原图
                    </button>
                </div>
            </div>
        </div>
        <div className="pose-detail-facts">
            <div className="pose-detail-badges">
                <Badge variant="outline" className="pose-tier-badge" data-tier={item.tier}>{item.tier}</Badge>
                <Badge variant="secondary">{item.angle}</Badge>
                {pair ? <Badge variant="outline" className="pose-badge-pair">双人姿势</Badge> : null}
            </div>
            <dl className="pose-facts">
                <Fact label="姿势名称" value={item.name} />
                <Fact label="所属体系" value={item.family} />
                <Fact label="分类" value={item.category} />
                <Fact label="姿势组" value={item.group} />
                <Fact label="角度" value={item.angle} />
                <Fact label="L 级" value={item.tier} />
            </dl>
            {pair ? <p className="pose-detail-note">双人姿势：画面含两位人物，出图时需要在提示词里描述双方关系与位置。</p> : null}
        </div>
    </DetailShell>;
}

function RefDetail({ detail, variant, onClose, copyText, onAddToTray, onInsert, addedToTray, insertDisabled, insertBusy }: LibraryDetailProps & { detail: { kind: "ref"; item: RefItem; collectionTitle?: string } }) {
    const { item, collectionTitle } = detail;
    const angles = item.angles?.length ? item.angles : [item.images];
    const [index, setIndex] = useState(0);
    const { copy, label, copied } = useCopyFeedback();

    // 换条目时回到第一张，避免沿用上一条的角度。
    useEffect(() => { setIndex(0); }, [item.id]);
    const safeIndex = Math.min(index, angles.length - 1);
    const image = angles[safeIndex] ?? item.images;
    const angle = item.angles?.length ? item.angles[safeIndex] : undefined;
    const angleLabel = angle?.label ?? angle?.labelEn;

    const zh = referenceText(item, "zh");
    const en = referenceText(item, "en");
    const action: DetailAction = { kind: "ref", item, image, imageIndex: safeIndex, angleLabel };
    const text = copyText ? copyText(detail) : copyTextFor(detail);

    return <DetailShell
        variant={variant}
        title={item.title}
        subtitle={[...new Set([collectionTitle, item.category].filter(Boolean))].join(" · ") || "参考条目"}
        onClose={onClose}
        footer={<>
            <Button type="button" variant="outline" size="sm" className="pose-detail-action" onClick={() => void copy("copy", text)}>
                {copied("copy") ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {label("copy", "复制描述")}
            </Button>
            {onAddToTray ? <Button type="button" size="sm" className="pose-detail-action" data-active={addedToTray || undefined} variant={addedToTray ? "secondary" : "default"} onClick={() => onAddToTray(action)}>
                {addedToTray ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {addedToTray ? "已在托盘" : "加入托盘"}
            </Button> : null}
            {variant === "sidebar" && onInsert ? <Button type="button" size="sm" className="pose-detail-action" disabled={insertDisabled || insertBusy} onClick={() => onInsert(action)}>
                <Sparkles aria-hidden="true" />
                {insertBusy ? "插入中…" : "插入画布"}
            </Button> : null}
        </>}
    >
        <div className="pose-detail-media">
            <Media src={image.thumb || image.original} alt={`${item.title}${angleLabel ? ` · ${angleLabel}` : ""}`} fit="contain" eager className="pose-detail-image" />
            {angles.length > 1 ? <div className="pose-detail-angles" role="group" aria-label="角度切换">
                {angles.map((candidate, candidateIndex) => {
                    const candidateLabel = item.angles ? (candidate.label ?? candidate.labelEn ?? `角度 ${candidateIndex + 1}`) : "主图";
                    return <button
                        key={`${candidate.thumb}-${candidateIndex}`}
                        type="button"
                        className="pose-angle-chip"
                        aria-pressed={candidateIndex === safeIndex}
                        onClick={() => setIndex(candidateIndex)}
                    >{candidateLabel}</button>;
                })}
            </div> : null}
        </div>
        <div className="pose-detail-facts">
            <div className="pose-detail-badges">
                {angleLabel && angles.length === 1 ? <Badge variant="secondary">{angleLabel}</Badge> : null}
                {item.category ? <Badge variant="outline">{item.category}</Badge> : null}
                {item.tags?.length ? <Badge variant="ghost">{item.tags.length} 个标签</Badge> : null}
            </div>
            <dl className="pose-facts">
                <Fact label="标题" value={item.title} />
                {item.category ? <Fact label="分类" value={item.category} /> : null}
                <Fact label="条目 ID" value={item.id} />
                {angles.length > 1 ? <Fact label="可用角度" value={`${angles.length} 个`} /> : null}
            </dl>
            {zh ? <Description label="中文描述" value={zh} onCopy={() => void copy("zh", zh)} copiedLabel={label("zh", "复制")} /> : null}
            {en ? <Description label="英文描述" value={en} onCopy={() => void copy("en", en)} copiedLabel={label("en", "复制")} /> : null}
            {item.tags?.length ? <div className="pose-tag-list">{item.tags.map((tag) => <span key={tag} className="pose-tag">{tag}</span>)}</div> : null}
        </div>
    </DetailShell>;
}

function Fact({ label, value }: { label: string; value: string }) {
    return <div className="pose-fact">
        <dt>{label}</dt>
        <dd title={value}>{value}</dd>
    </div>;
}

function Description({ label, value, onCopy, copiedLabel }: { label: string; value: string; onCopy: () => void; copiedLabel: string }) {
    return <section className="pose-description">
        <div className="pose-description-head">
            <h3>{label}</h3>
            <button type="button" className="pose-description-copy" onClick={onCopy}>{copiedLabel}</button>
        </div>
        <p className="pose-description-text">{value}</p>
    </section>;
}
