import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import type { CanvasNodeContentProps, CanvasNodeDefinition, CanvasTheme, NodeResourceContribution } from "@infinite-canvas/plugin-sdk";
import { imageUrl } from "../lib/image-source";

/** 自定义参考图节点：直接渲染远端图片地址，不依赖宿主只认 storageKey 的内置图片预览。 */
export const REFERENCE_NODE_TYPE = "infinite-canvas-pose-skill:reference";

function metaText(value: unknown): string {
    return typeof value === "string" ? value : "";
}

function Notice({ theme, text, detail }: { theme: CanvasTheme; text: string; detail?: string }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", height: "100%", padding: "0 16px", textAlign: "center", color: theme.node.muted }}>
            <ImageIcon size={24} style={{ opacity: 0.45 }} />
            <span style={{ fontSize: 12, lineHeight: "18px" }}>{text}</span>
            {detail ? <span style={{ fontSize: 10, lineHeight: "14px", color: theme.node.faint, wordBreak: "break-all" }}>{detail}</span> : null}
        </div>
    );
}

function ReferenceContent({ ctx }: CanvasNodeContentProps) {
    const { node, theme } = ctx;
    const url = metaText(node.metadata?.url);
    const name = metaText(node.metadata?.name);
    const slot = metaText(node.metadata?.slot);
    // 记录实际请求地址而不是原始 url：代理前缀变化后，同一原始地址应允许重新加载。
    const resolvedUrl = imageUrl(url);
    const [failedUrl, setFailedUrl] = useState<string>();

    if (!url) return <Notice theme={theme} text="缺少图片地址" />;
    if (failedUrl === resolvedUrl) return <Notice theme={theme} text="图片加载失败" detail={url} />;

    return (
        <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
            <img
                src={resolvedUrl}
                alt={name || node.title}
                draggable={false}
                onDragStart={(event) => event.preventDefault()}
                onError={() => setFailedUrl(resolvedUrl)}
                style={{ display: "block", width: "100%", height: "100%", objectFit: "contain", userSelect: "none" }}
            />
            {name || slot ? (
                <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderTop: `1px solid ${theme.node.stroke}`, background: theme.toolbar.panel, backdropFilter: "blur(6px)" }}>
                    {name ? <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11, lineHeight: "16px", color: theme.node.text }}>{name}</span> : null}
                    {slot ? <span style={{ flex: "0 0 auto", marginLeft: "auto", fontSize: 10, lineHeight: "16px", color: theme.node.muted }}>{slot}</span> : null}
                </div>
            ) : null}
        </div>
    );
}

export const referenceNode: CanvasNodeDefinition = {
    type: REFERENCE_NODE_TYPE,
    title: "参考图",
    icon: <ImageIcon size={16} />,
    description: "姿势或角色参考图",
    defaultSize: { width: 240, height: 320 },
    defaultMetadata: { url: "", name: "", slot: "", naturalWidth: 0, naturalHeight: 0 },
    showInCreateMenu: false,
    hidePanel: true,
    Content: ReferenceContent,
    appearance: (node) => metaText(node.metadata?.url) ? { background: "transparent", border: "none", bottomGradient: false } : { background: "fill", border: "normal", bottomGradient: true },
    keepAspectRatio: (node) => Boolean(node.metadata?.naturalWidth && node.metadata?.naturalHeight),
};

/** 作为上游输入时输出图片地址，下游生成直接使用该 URL。 */
export const referenceResource: NodeResourceContribution = {
    resolve: (node) => node.type === referenceNode.type && metaText(node.metadata?.url) ? { kind: "image", url: metaText(node.metadata?.url) } : null,
};
