import { useEffect, useState, type MouseEvent } from "react";
import { ImageOff, RotateCcw } from "lucide-react";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { imageUrl } from "../lib/image-source";
import { cx } from "./helpers";

export type MediaProps = {
    src: string;
    alt: string;
    /** cover 用于网格卡片，contain 用于详情大图。 */
    fit?: "cover" | "contain";
    /** 详情大图首屏就加载。 */
    eager?: boolean;
    /** 托盘等极小尺寸：失败时只留一个重试图标。 */
    compact?: boolean;
    className?: string;
};

type Status = "loading" | "ready" | "error";

/**
 * 图片加载失败时显示占位块和重试按钮，而不是空白。
 * 重试通过更换 key 强制浏览器重新请求。
 */
export function Media({ src, alt, fit = "cover", eager = false, compact = false, className }: MediaProps) {
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState<Status>(src ? "loading" : "error");
    const resolvedSrc = imageUrl(src);

    useEffect(() => {
        setAttempt(0);
        setStatus(src ? "loading" : "error");
    }, [src, resolvedSrc]);

    const retry = (event: MouseEvent) => {
        event.stopPropagation();
        setStatus("loading");
        setAttempt((value) => value + 1);
    };

    return <div className={cx("pose-media", `pose-media-${fit}`, compact && "pose-media-compact", className)} data-status={status}>
        {src && status !== "error" ? <img
            key={attempt}
            className="pose-media-img"
            src={resolvedSrc}
            alt={alt}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            draggable={false}
            onLoad={() => setStatus("ready")}
            onError={() => setStatus("error")}
        /> : null}
        {status === "loading" ? <span className="pose-media-shimmer" aria-hidden="true" /> : null}
        {status === "error" ? (compact
            ? (src
                ? <button type="button" className="pose-media-compact-retry" onClick={retry} aria-label={`重新加载：${alt}`} title="图片加载失败，点击重试">
                    <ImageOff aria-hidden="true" />
                </button>
                : <span className="pose-media-compact-empty" aria-hidden="true">—</span>)
            : <div className="pose-media-fallback">
                <ImageOff aria-hidden="true" className="pose-media-icon" />
                <p className="pose-media-text">{src ? "图片加载失败" : "暂无预览"}</p>
                {src ? <Button type="button" size="xs" variant="outline" className="pose-media-retry" onClick={retry}>
                    <RotateCcw aria-hidden="true" />重试
                </Button> : null}
            </div>) : null}
    </div>;
}
