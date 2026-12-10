import { useEffect, useRef, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@infinite-canvas/plugin-sdk/ui/tabs";
import type { CollectionId, CollectionMeta, PoseItem, PromptTemplate, RefItem } from "../types";
import { LibraryDetail, type DetailAction, type DetailData } from "./detail";
import { cx } from "./helpers";
import { PoseSection, type PoseFiltersValue } from "./pose-grid";
import { PromptList, type PromptAction } from "./prompt-list";
import { RefSection, type RefFiltersValue } from "./reference";
import type { LibraryTab, LibraryVariant } from "./helpers";

export type PoseTabProps = {
    items: PoseItem[];
    total?: number;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    filters: PoseFiltersValue;
    groups: string[];
    categories: string[];
    onFiltersChange: (next: PoseFiltersValue) => void;
    onReset?: () => void;
};

export type RefTabProps = {
    items: RefItem[];
    collections: CollectionMeta[];
    activeCollection: CollectionId;
    onCollectionChange: (id: CollectionId) => void;
    filters: RefFiltersValue;
    categories: string[];
    tags: string[];
    onFiltersChange: (next: RefFiltersValue) => void;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
};

export type PromptTabProps = {
    items: PromptTemplate[];
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    onInsertText?: (action: PromptAction) => void;
    onAddToTray?: (action: PromptAction) => void;
    isInTray?: (item: PromptTemplate) => boolean;
    insertDisabled?: boolean;
    insertBusy?: boolean;
};

export type LibraryBrowserProps = {
    variant: LibraryVariant;
    tab: LibraryTab;
    onTabChange: (tab: LibraryTab) => void;
    counts?: { pose?: number; reference?: number; prompt?: number };
    pose: PoseTabProps;
    reference: RefTabProps;
    prompts: PromptTabProps;
    /** 选中项由容器持有，页面抽屉与侧栏钻取共用。 */
    detail: DetailData | null;
    onDetailChange: (detail: DetailData | null) => void;
    onAddToTray?: (action: DetailAction) => void;
    onInsert?: (action: DetailAction) => void;
    addedToTray?: boolean;
    detailCopyText?: (detail: DetailData) => string;
    insertDisabled?: boolean;
    insertBusy?: boolean;
    /** 侧栏：托盘区，固定在内容下方。 */
    tray?: ReactNode;
    /** 页面：底部只读摘要区，排在标签内容之后、页脚之前。 */
    aside?: ReactNode;
    /** 页面顶部说明，侧栏省略。 */
    description?: string;
    /** 页头右侧附加操作。 */
    actions?: ReactNode;
    footerNote?: string;
};

const DEFAULT_FOOTER = "图片版权归原作者，仅限个人学习与非商业参考，插件不分发图片。";

export function LibraryBrowser(props: LibraryBrowserProps) {
    const { variant, tab, onTabChange, counts, detail, onDetailChange } = props;
    const sidebar = variant === "sidebar";
    const detailColumn = useRef<HTMLDivElement>(null);

    // 窄页面里详情在网格下方，打开时滚到它，避免“点了没反应”。
    useEffect(() => {
        if (!detail || sidebar) return;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        detailColumn.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    }, [detail, sidebar]);

    const detailNode = detail ? <LibraryDetail
        detail={detail}
        variant={variant}
        onClose={() => onDetailChange(null)}
        copyText={props.detailCopyText}
        onAddToTray={props.onAddToTray}
        onInsert={sidebar ? props.onInsert : undefined}
        addedToTray={props.addedToTray}
        insertDisabled={props.insertDisabled}
        insertBusy={props.insertBusy}
    /> : null;

    // 侧栏是钻取：选中条目后当前标签内替换成详情；页面是抽屉，网格仍在下面。
    const poseContent = sidebar && detail?.kind === "pose" ? detailNode : <PoseSection
        {...props.pose}
        onOpen={(item) => onDetailChange({ kind: "pose", item })}
    />;
    const refContent = sidebar && detail?.kind === "ref" ? detailNode : <RefSection
        {...props.reference}
        onOpen={(item) => onDetailChange({
            kind: "ref",
            item,
            collectionTitle: props.reference.collections.find((entry) => entry.id === props.reference.activeCollection)?.title,
        })}
    />;

    const tabsRoot = (content: ReactNode) => <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as LibraryTab)}
        className="pose-tabs-root"
    >
        <TabsList variant="line" className="pose-tabs-list">
            <TabsTrigger value="pose" className="pose-tab">
                姿势图集
                {counts?.pose !== undefined ? <span className="pose-tab-count">{counts.pose}</span> : null}
            </TabsTrigger>
            <TabsTrigger value="reference" className="pose-tab">
                角色参考
                {counts?.reference !== undefined ? <span className="pose-tab-count">{counts.reference}</span> : null}
            </TabsTrigger>
            <TabsTrigger value="prompt" className="pose-tab">
                配方模板
                {counts?.prompt !== undefined ? <span className="pose-tab-count">{counts.prompt}</span> : null}
            </TabsTrigger>
        </TabsList>
        {content}
    </Tabs>;

    const panels = <>
        <TabsContent value="pose" className="pose-tab-content">{poseContent}</TabsContent>
        <TabsContent value="reference" className="pose-tab-content">{refContent}</TabsContent>
        <TabsContent value="prompt" className="pose-tab-content">
            <PromptList
                items={props.prompts.items}
                loading={props.prompts.loading}
                error={props.prompts.error}
                onRetry={props.prompts.onRetry}
                variant={variant}
                onInsertText={props.prompts.onInsertText}
                onAddToTray={props.prompts.onAddToTray}
                isInTray={props.prompts.isInTray}
                insertDisabled={props.prompts.insertDisabled}
                insertBusy={props.prompts.insertBusy}
            />
        </TabsContent>
    </>;

    if (sidebar) return <div className={cx("pose-app", "pose-app-sidebar")}>
        {tabsRoot(panels)}
        {props.tray ? <div className="pose-app-tray">{props.tray}</div> : null}
    </div>;

    return <div className={cx("pose-app", "pose-app-page")}>
        <header className="pose-app-head">
            <div className="pose-app-heading">
                <h1 className="pose-app-title">姿势参考库</h1>
                {props.description ? <p className="pose-app-description">{props.description}</p> : null}
            </div>
            {props.actions ? <div className="pose-app-actions">{props.actions}</div> : null}
        </header>
        {tabsRoot(<div className="pose-app-body" data-detail={detailNode ? "open" : undefined}>
            <main className="pose-app-main">{panels}</main>
            {detailNode ? <div ref={detailColumn} className="pose-app-side-detail">{detailNode}</div> : null}
        </div>)}
        {props.aside ? <div className="pose-app-aside">{props.aside}</div> : null}
        <footer className="pose-app-foot">
            <p>{props.footerNote ?? DEFAULT_FOOTER}</p>
        </footer>
    </div>;
}
