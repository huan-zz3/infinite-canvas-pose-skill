#!/usr/bin/env node
/**
 * 本地图片代理（零依赖 Node ESM）。
 *
 * 用途：浏览器无法直连上游图床时，由本机服务代为请求并转发图片。
 * 插件会把图片地址拼成 http://<host>:<port>/proxy?url=<encoded>。
 *
 * 默认仅监听 127.0.0.1，仅限本机使用；有域名白名单但无鉴权。
 *
 * 用法：node scripts/image-proxy.mjs
 *       PORT=3200 node scripts/image-proxy.mjs
 *       ALLOW_HOSTS=a.example.com,b.example.com node scripts/image-proxy.mjs
 */
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { networkInterfaces } from "node:os";

const PORT = Number(process.env.PORT) || 3200;
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BUFFER = 40 * 1024 * 1024;
const TIMEOUT_MS = 40_000;

const DEFAULT_ALLOW_HOSTS = ["ai-pose-gallery.anhao.app", "pwimg.0vo.pro", "charadb-2fi.pages.dev"];

/** 白名单域名，大小写不敏感；ALLOW_HOSTS 以逗号分隔追加或覆盖。 */
const ALLOW_HOSTS = new Set(
    [
        ...DEFAULT_ALLOW_HOSTS,
        ...(process.env.ALLOW_HOSTS ?? "").split(",").map((item) => item.trim()),
    ]
        .filter(Boolean)
        .map((item) => item.toLowerCase()),
);

const CONTENT_TYPES = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    svg: "image/svg+xml",
};

function contentTypeFor(rawUrl) {
    let pathname = "";
    try {
        pathname = new URL(rawUrl).pathname;
    } catch {
        return "application/octet-stream";
    }
    const ext = pathname.slice(pathname.lastIndexOf(".") + 1).toLowerCase();
    return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

/** 只代理白名单图床，避免变成任意 URL 的开放代理。 */
function isAllowedHost(value) {
    try {
        return ALLOW_HOSTS.has(new URL(value).hostname.toLowerCase());
    } catch {
        return false;
    }
}

/** 走系统代理环境变量请求图片；-f 使 HTTP 4xx/5xx 直接失败。curl 不可用或失败时由调用方回退。 */
function fetchWithCurl(url) {
    return new Promise((resolve, reject) => {
        execFile(
            "curl",
            ["-fsL", "--max-time", String(TIMEOUT_MS / 1000), url],
            { encoding: "buffer", maxBuffer: MAX_BUFFER },
            (error, stdout) => {
                if (error) {
                    reject(error);
                    return;
                }
                if (!stdout || stdout.length === 0) {
                    reject(new Error("curl 返回空响应"));
                    return;
                }
                resolve(stdout);
            },
        );
    });
}

/** Node 原生直连，作为 curl 缺失或失败时的回退。流式读取并限制大小，与 curl 的 maxBuffer 对齐。 */
async function fetchDirect(url) {
    const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`上游返回 ${response.status}`);
    if (!response.body) throw new Error("上游返回空响应");
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BUFFER) {
            await reader.cancel();
            throw new Error(`响应超过大小上限 ${Math.round(MAX_BUFFER / 1024 / 1024)} MB`);
        }
        chunks.push(value);
    }
    if (size === 0) throw new Error("上游返回空响应");
    return Buffer.concat(chunks);
}

function sendText(res, status, body, headers = {}) {
    const payload = Buffer.from(body, "utf8");
    res.writeHead(status, {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Length": payload.length,
        ...headers,
    });
    res.end(payload);
}

const HELP_PAGE = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<title>本地图片代理</title>
<body style="font-family: system-ui, sans-serif; max-width: 42rem; margin: 4rem auto; padding: 0 1.5rem; line-height: 1.7;">
<h1 style="font-size: 1.25rem;">本地图片代理已启动</h1>
<p>把下面的地址填入「设置 → 插件 → 姿势参考库 → 关于与数据 → 图片显示」：</p>
<pre style="padding: 12px; background: #f4f4f5; border-radius: 8px; overflow-wrap: anywhere;">http://127.0.0.1:${PORT}/proxy?url=</pre>
<p style="color: #71717a;">默认仅监听 <code>127.0.0.1</code>，仅限本机使用。接口：<code>GET /proxy?url=&lt;编码后的图片地址&gt;</code>。只代理白名单图床域名（可用 <code>ALLOW_HOSTS</code> 扩展），不做鉴权。</p>
</body>
</html>`;

async function handleProxy(req, res) {
    const requestUrl = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
    const target = requestUrl.searchParams.get("url");

    if (!target) {
        sendText(res, 400, "缺少 url 参数。");
        return;
    }
    if (!isHttpUrl(target)) {
        sendText(res, 400, "url 必须是 http 或 https 绝对地址。");
        return;
    }
    if (!isAllowedHost(target)) {
        sendText(res, 403, "该地址不在允许的图床域名列表内。\n可用 ALLOW_HOSTS=host1,host2 扩展白名单后重启代理。");
        return;
    }

    let body;
    try {
        body = await fetchWithCurl(target);
    } catch (curlError) {
        try {
            body = await fetchDirect(target);
        } catch (fetchError) {
            const curlReason = curlError instanceof Error ? curlError.message : String(curlError);
            const fetchReason = fetchError instanceof Error ? fetchError.message : String(fetchError);
            sendText(res, 502, `图片获取失败。\ncurl: ${curlReason}\nfetch: ${fetchReason}`);
            return;
        }
    }

    res.writeHead(200, {
        "Content-Type": contentTypeFor(target),
        "Content-Length": body.length,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600",
    });
    res.end(body);
}

const server = createServer((req, res) => {
    const requestUrl = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
    if (requestUrl.pathname !== "/proxy") {
        const payload = Buffer.from(HELP_PAGE, "utf8");
        res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Length": payload.length,
        });
        res.end(payload);
        return;
    }
    if (req.method !== "GET") {
        sendText(res, 405, "只支持 GET。", { Allow: "GET" });
        return;
    }
    handleProxy(req, res).catch((error) => {
        console.error("图片代理处理失败：", error);
        if (!res.headersSent) sendText(res, 502, "图片获取失败。");
        else res.end();
    });
});

server.on("error", (error) => {
    console.error(`图片代理启动失败（${HOST}:${PORT}）：`, error);
    process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
    console.log(`image proxy listening on ${HOST}:${PORT}（默认仅本机）`);
    console.log(`  本机地址：http://127.0.0.1:${PORT}/proxy?url=`);
    // 仅绑定回环地址时网卡地址不可达，不打印以免误导。
    const loopback = HOST === "127.0.0.1" || HOST === "localhost" || HOST === "::1";
    if (!loopback) {
        for (const entries of Object.values(networkInterfaces())) {
            for (const entry of entries ?? []) {
                if (entry.family === "IPv4" && !entry.internal) {
                    console.log(`  网卡地址：http://${entry.address}:${PORT}/proxy?url=`);
                }
            }
        }
    }
    console.log(`  允许的图床域名：${[...ALLOW_HOSTS].join(", ")}（可用 ALLOW_HOSTS 扩展）`);
    console.log("  安全提示：默认仅监听 127.0.0.1，仅限本机使用；只代理白名单域名、无鉴权。");
});
