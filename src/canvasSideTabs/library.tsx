import { useState } from "react";
import { Images } from "lucide-react";
import type { PluginCanvasSideTab, PluginContext } from "@infinite-canvas/plugin-sdk";
import type { CanvasSideTabView } from "@infinite-canvas/plugin-sdk";
import type { TrayState } from "../types";
import { LibraryBrowser, TrayPanel, type DetailAction, type PromptAction } from "../components";
import { buildTrayEntry } from "../lib/data";
import { insertPrompt, insertTray } from "../lib/insert";
import { clearTray, getTray, removeTrayEntry } from "../lib/tray-store";
import { useLibraryData } from "../lib/use-library-data";

type Notice = { kind: "success" | "error"; text: string };

function errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function LibrarySideContent({ ctx, view }: { ctx: PluginContext; view: CanvasSideTabView }) {
    const library = useLibraryData(ctx);
    const [insertBusy, setInsertBusy] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);
    const filled = Object.keys(library.tray).length > 0;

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
            setNotice({ kind: "success", text: successText(result.nodeIds) });
        } catch (error) {
            if (ctx.signal.aborted) return;
            console.error("[infinite-canvas-pose-skill] 插入画布失败。", error);
            setNotice({ kind: "error", text: errorText(error) });
        } finally {
            if (!ctx.signal.aborted) setInsertBusy(false);
        }
    };

    const insertWholeTray = () => runInsert(() => insertTray(ctx.canvas(), view.getCenter(), getTray(), { signal: ctx.signal }));

    const insertDetail = (action: DetailAction) => {
        const entry = action.kind === "pose"
            ? buildTrayEntry("pose", action.item)
            : buildTrayEntry("ref", action.item, action.imageIndex);
        // 详情插入只插当前条目：用临时托盘，不写入全局托盘。
        const tempTray: TrayState = { [entry.slot]: entry };
        void runInsert(
            () => insertTray(ctx.canvas(), view.getCenter(), tempTray, { signal: ctx.signal }),
            () => "已插入当前条目",
        );
    };

    const insertPromptText = (action: PromptAction) => {
        void runInsert(() => insertPrompt(ctx.canvas(), view.getCenter(), action.text, action.item.title, { signal: ctx.signal }));
    };

    const remove = (slot: Parameters<typeof removeTrayEntry>[0]) => {
        setNotice(null);
        removeTrayEntry(slot);
    };

    const clear = () => {
        setNotice(null);
        clearTray();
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
        onAddToTray={(action) => { setNotice(null); library.addToTray(action); }}
        addedToTray={library.addedToTray}
        onInsert={insertDetail}
        insertDisabled={insertBusy}
        insertBusy={insertBusy}
        tray={<>
            <TrayPanel
                tray={library.tray}
                onRemove={remove}
                onClear={clear}
                onInsert={insertWholeTray}
                insertBusy={insertBusy}
                hint={notice?.kind === "error" ? notice.text : undefined}
            />
            {notice && (notice.kind === "success" || filled)
                ? <p className="pose-tray-hint" role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>
                : null}
        </>}
    />;
}

export const librarySideTab: PluginCanvasSideTab = {
    title: "姿势参考库",
    icon: <Images size={14} />,
    Content: ({ ctx, view }) => <LibrarySideContent ctx={ctx} view={view} />,
};
