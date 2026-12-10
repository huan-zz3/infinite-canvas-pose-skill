import { useEffect, useState, type CSSProperties } from "react";
import type { PluginContext, PluginSettings } from "@infinite-canvas/plugin-sdk";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import manifest from "../../plugin.json";
import { dataMeta } from "../lib/data";
import { setImageProxy, useImageProxy } from "../lib/image-source";

const numberFormat = new Intl.NumberFormat("zh-CN");

const sectionStyle: CSSProperties = {
    border: "1px solid var(--border)",
    borderRadius: "calc(var(--radius) + 4px)",
    padding: "16px 20px",
    display: "grid",
    gap: 10,
};

const headingStyle: CSSProperties = {
    margin: 0,
    fontSize: 14,
    fontWeight: 600,
    letterSpacing: "-0.01em",
};

const listStyle: CSSProperties = {
    margin: 0,
    display: "grid",
    gridTemplateColumns: "minmax(6rem, max-content) 1fr",
    gap: "8px 20px",
    fontSize: 13,
    lineHeight: 1.6,
};

const termStyle: CSSProperties = { margin: 0, color: "var(--muted-foreground)" };
const valueStyle: CSSProperties = { margin: 0, overflowWrap: "anywhere" };

const noteStyle: CSSProperties = {
    margin: 0,
    fontSize: 12.5,
    lineHeight: 1.7,
    color: "var(--muted-foreground)",
};

const inputStyle: CSSProperties = {
    flex: "1 1 20rem",
    minWidth: 0,
    padding: "6px 10px",
    fontSize: 12.5,
    color: "var(--foreground)",
    background: "var(--background)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius)",
};

const SOURCE_LABELS: Record<string, string> = {
    gallery: "姿势图集",
    collections: "角色参考集合",
    prompts: "作者提示词",
};

function generatedAtLabel(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" });
}

function About({ ctx }: { ctx: PluginContext }) {
    const sources = Object.entries(dataMeta.sources);
    return <div style={{ display: "grid", gap: 16, maxWidth: "52rem", padding: "20px 4px" }}>
        <section style={sectionStyle}>
            <h2 style={headingStyle}>数据概览</h2>
            <dl style={listStyle}>
                <dt style={termStyle}>姿势条目</dt>
                <dd style={valueStyle}>{numberFormat.format(dataMeta.gallery)} 条</dd>
                <dt style={termStyle}>角色参考</dt>
                <dd style={valueStyle}>{numberFormat.format(dataMeta.collections)} 条</dd>
                <dt style={termStyle}>作者配方</dt>
                <dd style={valueStyle}>{numberFormat.format(dataMeta.prompts)} 条</dd>
                <dt style={termStyle}>生成时间</dt>
                <dd style={valueStyle}>{generatedAtLabel(dataMeta.generatedAt)}</dd>
                <dt style={termStyle}>插件版本</dt>
                <dd style={valueStyle}>{manifest.version}</dd>
            </dl>
        </section>

        <section style={sectionStyle}>
            <h2 style={headingStyle}>来源与授权</h2>
            <dl style={listStyle}>
                <dt style={termStyle}>上游仓库</dt>
                <dd style={valueStyle}>
                    <a href="https://github.com/Arekejoker/qwen21-nsfw-pose-skill" target="_blank" rel="noreferrer noopener">qwen21-nsfw-pose-skill</a>
                </dd>
                {sources.map(([key, path]) => <SourceRow key={key} label={SOURCE_LABELS[key] ?? key} path={path} />)}
            </dl>
            <p style={noteStyle}>图片版权归原作者所有，仅限个人学习与非商业参考。插件不重新分发图片，只保存条目的原始地址与描述；引用前请遵守上游仓库与原作者的授权要求。</p>
        </section>

        <section style={sectionStyle}>
            <h2 style={headingStyle}>当前范围</h2>
            <p style={noteStyle}>本版本提供 2D 姿势图集、角色参考、作者配方与画布插入。3D 姿势预览和命令行（CLI）工具尚未包含，后续版本再补充。</p>
        </section>

        <ImageProxySection ctx={ctx} />
    </div>;
}

function ImageProxySection({ ctx }: { ctx: PluginContext }) {
    const current = useImageProxy();
    const [value, setValue] = useState(current);

    useEffect(() => {
        setValue(current);
    }, [current]);

    return <section style={sectionStyle}>
        <h2 style={headingStyle}>图片显示</h2>
        <p style={noteStyle}>插件不缓存图片，图片按需从上游地址加载。浏览器无法直连上游时，先在本机启动图片代理，再在这里填写代理地址。代理只影响显示与预载，节点保存的仍是原始图片地址。</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input
                type="url"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="http://127.0.0.1:3200/proxy?url="
                aria-label="图片代理地址"
                spellCheck={false}
                style={inputStyle}
            />
            <Button type="button" size="sm" onClick={() => setImageProxy(ctx, value)}>保存</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => {
                setValue("");
                setImageProxy(ctx, "");
            }}>清除</Button>
        </div>
        <p style={noteStyle}>
            当前状态：{current ? "已启用" : "未启用"}
            {current ? <span style={{ marginLeft: 6, color: "var(--muted-foreground)", overflowWrap: "anywhere" }}>{current}</span> : null}
        </p>
        <p style={noteStyle}>启动方式：<code>node scripts/image-proxy.mjs</code>，默认仅监听 <code>127.0.0.1:3200</code>（可用 <code>PORT</code> 环境变量调整端口）。填 <code>http://127.0.0.1:3200/proxy?url=</code> 即可。</p>
        <p style={noteStyle}>代理只转发上游图床白名单域名（默认 <code>ai-pose-gallery.anhao.app</code>、<code>pwimg.0vo.pro</code>、<code>charadb-2fi.pages.dev</code>，可用 <code>ALLOW_HOSTS=host1,host2</code> 扩展），没有鉴权，仅限本机使用。</p>
    </section>;
}

function SourceRow({ label, path }: { label: string; path: string }) {
    return <>
        <dt style={termStyle}>{label}</dt>
        <dd style={{ ...valueStyle, fontSize: 12, color: "var(--muted-foreground)" }}>{path}</dd>
    </>;
}

export const aboutSettings: PluginSettings = {
    id: "infinite-canvas-pose-skill:about",
    title: "关于与数据",
    Content: About,
};
