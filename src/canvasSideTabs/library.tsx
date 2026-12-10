import { useState } from "react";
import { Images } from "lucide-react";
import type { PluginCanvasSideTab, PluginContext } from "@infinite-canvas/plugin-sdk";
import type { CanvasSideTabView } from "@infinite-canvas/plugin-sdk";
import type { TrayState } from "../types";
import { LibraryBrowser, TrayDock, type DetailAction, type PromptAction } from "../components";
import { buildTrayEntry, slotLabel } from "../lib/data";
import { insertPrompt, insertTray, resolveInsertPlacement } from "../lib/insert";
import { clearTray, getTray, removeTrayEntry } from "../lib/tray-store";
import { useLibraryData } from "../lib/use-library-data";

type Notice = { kind: "success" | "error"; text: string; nodeIds?: string[] };

function errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function LibrarySideContent({ ctx, view }: { ctx: PluginContext; view: CanvasSideTabView }) {
    const library = useLibraryData(ctx);
    const [insertBusy, setInsertBusy] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);

    const runInsert = async (
        action: () => Promise<{ nodeIds: string[] }>,
        successText: (nodeIds: string[]) => string = (nodeIds) => `已插入 ${nodeIds.length} 个节点`,
    ) => {
        if (insertBusy) return;
        setInsertBusy(true);
        setNotice(null);
        try {
            const result = await action();
            if (ctx.signal.aborted) return;
            setNotice({ kind: "success", text: successText(result.nodeIds), nodeIds: result.nodeIds });
        } catch (error) {
            if (ctx.signal.aborted) return;
            console.error("[infinite-canvas-pose-skill] 插入画布失败。", error);
            setNotice({ kind: "error", text: errorText(error) });
        } finally {
            if (!ctx.signal.aborted) setInsertBusy(false);
        }
    };

    const insertWholeTray = () => {
        const canvas = ctx.canvas();
        // 落点与连线目标在点击时快照：选中一个媒体节点时插到它右侧并连线。
        const placement = resolveInsertPlacement(canvas, view.getCenter());
        void runInsert(() => insertTray(canvas, placement.center, getTray(), {
            signal: ctx.signal,
            connectToNodeId: placement.connectToNodeId,
        }));
    };

    const insertDetail = (action: DetailAction) => {
        const entry = action.kind === "pose"
            ? buildTrayEntry("pose", action.item)
            : buildTrayEntry("ref", action.item, action.imageIndex);
        // 详情插入只插当前条目：用临时托盘，不写入全局托盘。
        const tempTray: TrayState = { [entry.slot]: entry };
        const canvas = ctx.canvas();
        const placement = resolveInsertPlacement(canvas, view.getCenter());
        void runInsert(
            () => insertTray(canvas, placement.center, tempTray, {
                signal: ctx.signal,
                connectToNodeId: placement.connectToNodeId,
            }),
            () => "已插入当前条目",
        );
    };

    const insertPromptText = (action: PromptAction) => {
        const canvas = ctx.canvas();
        // 作者提示词同样落到选中节点右侧；文本节点不连线。
        const placement = resolveInsertPlacement(canvas, view.getCenter());
        void runInsert(() => insertPrompt(canvas, placement.center, action.text, action.item.title, { signal: ctx.signal }));
    };

    const addToTray = (action: DetailAction) => {
        setNotice(null);
        // 钉住的是详情当前视角对应的条目；buildTrayEntry 只用 action.item。
        library.addToTray(action);
        const entry = action.kind === "pose"
            ? buildTrayEntry("pose", action.item)
            : buildTrayEntry("ref", action.item, action.imageIndex);
        const angle = action.kind === "pose"
            ? `（${action.item.angle}）`
            : action.angleLabel ? `（${action.angleLabel}）` : "";
        setNotice({ kind: "success", text: `已加入托盘：${slotLabel(entry.slot)} · ${entry.title}${angle}` });
    };

    const remove = (slot: Parameters<typeof removeTrayEntry>[0]) => {
        setNotice(null);
        removeTrayEntry(slot);
    };

    const clear = () => {
        setNotice(null);
        clearTray();
    };

    // nodeIds[0] 恒为第一个图片节点（文本节点排在其后）。
    const focusFirstNode = () => {
        const first = notice?.nodeIds?.[0];
        if (!first) return;
        void view.focusNode(first).catch((error: unknown) => {
            if (ctx.signal.aborted) return;
            setNotice({ kind: "error", text: errorText(error) });
        });
    };

    return <LibraryBrowser
        variant="sidebar"
        tab={library.tab}
        onTabChange={library.changeTab}
        counts={library.counts}
        pose={library.pose}
        reference={library.reference}
        prompts={{
            ...library.prompt,
            onInsertText: insertPromptText,
            insertDisabled: insertBusy,
            insertBusy,
        }}
        detail={library.detail}
        onDetailChange={library.setDetail}
        siblings={library.pose.siblings}
        onAddToTray={addToTray}
        addedToTray={library.addedToTray}
        onInsert={insertDetail}
        insertDisabled={insertBusy}
        insertBusy={insertBusy}
        tray={<>
            {notice ? <p className="pose-notice" role={notice.kind === "error" ? "alert" : "status"}>
                {notice.text}
                {notice.nodeIds?.length
                    ? <button type="button" className="pose-notice-action" onClick={focusFirstNode}>查看画布</button>
                    : null}
            </p> : null}
            <TrayDock
                tray={library.tray}
                onRemove={remove}
                onClear={clear}
                onInsert={insertWholeTray}
                insertBusy={insertBusy}
                insertDisabled={insertBusy}
            />
        </>}
    />;
}

export const librarySideTab: PluginCanvasSideTab = {
    title: "姿势库",
    icon: <Images size={14} />,
    Content: ({ ctx, view }) => <LibrarySideContent ctx={ctx} view={view} />,
};
