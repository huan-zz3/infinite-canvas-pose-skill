import { Images } from "lucide-react";
import type { PluginContext, PluginPage } from "@infinite-canvas/plugin-sdk";
import { LibraryBrowser, formatCount } from "../components";
import { collectionList, dataMeta, prompts } from "../lib/data";
import { useLibraryData } from "../lib/use-library-data";

function LibraryPageContent({ ctx }: { ctx: PluginContext }) {
    const library = useLibraryData(ctx);
    return <LibraryBrowser
        variant="page"
        tab={library.tab}
        onTabChange={library.changeTab}
        counts={library.counts}
        pose={library.pose}
        reference={library.reference}
        prompts={library.prompt}
        detail={library.detail}
        onDetailChange={library.setDetail}
        siblings={library.pose.siblings}
        description={`收录 ${formatCount(dataMeta.gallery)} 条姿势、${formatCount(dataMeta.collections)} 条角色参考，覆盖 ${collectionList.length} 个集合与 ${prompts.length} 个作者配方。加入托盘与插入只在画布左侧「姿势库」。`}
    />;
}

export const libraryPage: PluginPage = {
    id: "infinite-canvas-pose-skill:library",
    title: "姿势参考库",
    icon: <Images size={16} />,
    navigation: true,
    Content: ({ ctx }) => <LibraryPageContent ctx={ctx} />,
};
