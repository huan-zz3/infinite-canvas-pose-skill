import { contribute, definePlugin } from "@infinite-canvas/plugin-sdk";
import { agentTools, canvasSideTabs, commands, nodeResources, nodes, pages, settings } from "@infinite-canvas/plugin-sdk/builtin";
import { librarySideTab } from "./canvasSideTabs/library";
import { insertCommand, insertTool } from "./commands/insert";
import { searchCommand, searchTool } from "./commands/search";
import { referenceNode, referenceResource } from "./nodes/reference";
import { libraryPage } from "./pages/library";
import { aboutSettings } from "./settings/about";
import { hydrateImageProxy } from "./lib/image-source";
import "./styles/library.css";

export default definePlugin({
    setup: (ctx) => {
        void hydrateImageProxy(ctx);
    },
    contributions: [
        contribute(pages, { id: libraryPage.id, value: libraryPage }),
        contribute(canvasSideTabs, { id: "infinite-canvas-pose-skill:library-sidebar", value: librarySideTab }),
        contribute(commands, { id: searchCommand.command.id, value: searchCommand }),
        contribute(commands, { id: insertCommand.command.id, value: insertCommand }),
        contribute(agentTools, { id: searchTool.command.id, value: searchTool }),
        contribute(agentTools, { id: insertTool.command.id, value: insertTool }),
        contribute(nodes, { id: referenceNode.type, value: referenceNode }),
        contribute(nodeResources, { id: "infinite-canvas-pose-skill:reference-resource", value: referenceResource }),
        contribute(settings, { id: aboutSettings.id, value: aboutSettings }),
    ],
});
