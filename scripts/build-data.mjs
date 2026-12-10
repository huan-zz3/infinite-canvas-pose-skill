// 数据层生成脚本：把 qwen21-nsfw-pose-skill 的目录数据转换为插件内的 JSON。
// 纯 Node ESM，无第三方依赖。直接运行：node scripts/build-data.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_ROOT = path.join(ROOT, "qwen21-nsfw-pose-skill");
const GALLERY_SOURCE = path.join(SOURCE_ROOT, "pose_library", "gallery_poses", "catalog.json");
const CATALOG_DIR = path.join(SOURCE_ROOT, "reference_library", "catalog");
const PROMPTS_DIR = path.join(SOURCE_ROOT, "prompts");
const OUT_DIR = path.join(ROOT, "src", "data");
const OUT_COLLECTIONS_DIR = path.join(OUT_DIR, "collections");

const GALLERY_BASE = "https://ai-pose-gallery.anhao.app/";
const REF_BASE = "https://pwimg.0vo.pro/";

// 上游 10 个目录的可消费顺序与中文标题。
const COLLECTIONS = [
    { id: "portrait", file: "portrait.json", title: "人像" },
    { id: "costume", file: "costume.json", title: "服装" },
    { id: "anime", file: "anime.json", title: "动画服装" },
    { id: "dynasty", file: "dynasties.json", title: "历代服饰" },
    { id: "hair", file: "hair.json", title: "发型" },
    { id: "expression", file: "expression.json", title: "表情" },
    { id: "scene", file: "scene.json", title: "场景" },
    { id: "light", file: "light.json", title: "光影" },
    { id: "prop", file: "prop.json", title: "道具" },
    { id: "furniture", file: "furniture.json", title: "家具" },
];

const PROMPTS = [
    { id: "taws_v13_massage", title: "Taws v1.3 Massage" },
    { id: "taws_v13_shower", title: "Taws v1.3 Shower" },
    { id: "thesealpacas_v2_selfie", title: "TheseAlpacas v2 Selfie" },
];

// 姿势分级显式常量表。category 为 "*" 表示该体系下的其余分类。
const TIER_RULES = [
    { family: "上半身单人", category: "可爱系", tier: "L0" },
    { family: "上半身单人", category: "挤胸・强调事业线系", tier: "L2" },
    { family: "上半身单人", category: "性感・大胆系", tier: "L2" },
    { family: "全身单人・标准系", category: "*", tier: "L1" },
    { family: "全身单人・性感系", category: "特殊", tier: "L3" },
    { family: "全身单人・性感系", category: "*", tier: "L2" },
    { family: "双人缠绵", category: "贴脸系", tier: "L2" },
    { family: "双人缠绵", category: "*", tier: "L3" },
];

const TIER_EXACT = new Map();
const TIER_WILDCARD = new Map();
for (const rule of TIER_RULES) {
    if (rule.category === "*") {
        TIER_WILDCARD.set(rule.family, rule.tier);
    } else {
        TIER_EXACT.set(`${rule.family}\u0000${rule.category}`, rule.tier);
    }
}

const ANGLE_KEYS = {
    正面: "front",
    斜侧: "diag",
    侧面: "side",
    俯视: "high",
    仰视: "low",
};
const ANGLE_KEY_SET = new Set(Object.values(ANGLE_KEYS));

const EXPECTED = {
    gallery: 1439,
    // 上游 README 的 5,703 = 288 组姿势 + 288 组深度 + 10 个目录 5,127 条；
    // 本插件只消费 10 个目录，因此以实际目录合计 5,127 为准。
    collections: 5127,
    prompts: 3,
};

function matchTier(family, category) {
    const exact = TIER_EXACT.get(`${family}\u0000${category}`);
    if (exact) return { tier: exact, matched: true };
    const wildcard = TIER_WILDCARD.get(family);
    if (wildcard) return { tier: wildcard, matched: true };
    return { tier: "L1", matched: false };
}

export function tierFor(family, category) {
    return matchTier(family, category).tier;
}

export function poseImageUrl(relative) {
    return absoluteUrl(GALLERY_BASE, relative);
}

export function refImageUrl(relative) {
    return absoluteUrl(REF_BASE, relative);
}

function absoluteUrl(base, relative) {
    const value = String(relative || "");
    if (!value) return "";
    if (/^https?:\/\//i.test(value)) return encodeURI(value);
    return encodeURI(base + value.replace(/^\/+/, ""));
}

export function angleKeyOf(angle, id) {
    if (ANGLE_KEYS[angle]) return ANGLE_KEYS[angle];
    const suffix = String(id || "").match(/_([a-z]+)$/);
    if (suffix && ANGLE_KEY_SET.has(suffix[1])) return suffix[1];
    throw new Error(`无法识别的角度：${JSON.stringify(angle)}（id=${JSON.stringify(id)}）`);
}

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, "utf8"));
}

function assertSourceFile(file) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        throw new Error(`缺少数据源文件：${file}`);
    }
}

function assertSourceDir(dir) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        throw new Error(`缺少数据源目录：${dir}`);
    }
}

function assertCount(label, actual, expected) {
    if (actual !== expected) {
        throw new Error(`${label} 条数不符：期望 ${expected}，实际 ${actual}`);
    }
}

function checkSources() {
    if (!fs.existsSync(SOURCE_ROOT) || !fs.statSync(SOURCE_ROOT).isDirectory()) {
        throw new Error(`数据子模块缺失：${SOURCE_ROOT}\n请先执行 git submodule update --init qwen21-nsfw-pose-skill`);
    }
    assertSourceFile(GALLERY_SOURCE);
    assertSourceDir(CATALOG_DIR);
    assertSourceDir(PROMPTS_DIR);
    for (const collection of COLLECTIONS) {
        assertSourceFile(path.join(CATALOG_DIR, collection.file));
    }
    for (const prompt of PROMPTS) {
        assertSourceFile(path.join(PROMPTS_DIR, `${prompt.id}.txt`));
        assertSourceFile(path.join(PROMPTS_DIR, `${prompt.id}.params.json`));
    }
}

function buildGallery() {
    const rows = readJson(GALLERY_SOURCE);
    if (!Array.isArray(rows)) {
        throw new Error(`姿势目录不是数组：${GALLERY_SOURCE}`);
    }

    const tierCounts = { L0: 0, L1: 0, L2: 0, L3: 0 };
    const unmatched = new Set();
    const items = rows.map((row, index) => {
        const id = row && row.id ? String(row.id) : "";
        if (!id) throw new Error(`姿势目录第 ${index + 1} 条缺少 id`);
        const family = String(row["体系"] || "");
        const category = String(row["分类"] || "");
        const match = matchTier(family, category);
        if (!match.matched) unmatched.add(`${family} / ${category}`);
        tierCounts[match.tier] += 1;
        return {
            id,
            group: id.replace(/_(front|diag|side|high|low)$/, ""),
            name: String(row["姿势名称"] || ""),
            family,
            category,
            angle: String(row["角度"] || ""),
            angleKey: angleKeyOf(row["角度"], id),
            search: String(row["检索"] || ""),
            tier: match.tier,
            thumb: poseImageUrl(row["缩略图"]),
            image: poseImageUrl(row["原图"]),
        };
    });

    return { items, tierCounts, unmatched };
}

function toRefImage(source) {
    if (!source || typeof source !== "object") return null;
    // 上游部分条目（anime / hair）的 o 为空字符串，但 i/m 仍是有效原图。
    const thumb = source.t || source.m || source.i || source.o || "";
    const original = source.o || source.i || source.m || source.t || "";
    if (!thumb && !original) return null;
    return {
        thumb: refImageUrl(thumb || original),
        original: refImageUrl(original || thumb),
    };
}

function buildRefItem(row, collection) {
    const id = row && row.id ? String(row.id) : "";
    if (!id) throw new Error(`集合 ${collection} 存在缺少 id 的条目`);

    const anglesSource = Array.isArray(row.angles) && row.angles.length > 0 ? row.angles : null;
    const firstAngle = anglesSource ? anglesSource[0] : null;
    const images = toRefImage(row) || toRefImage(firstAngle);
    if (!images) {
        throw new Error(`集合 ${collection} 的条目 ${id} 顶层与 angles 都缺少图片`);
    }

    let angles;
    if (anglesSource) {
        angles = anglesSource.map((angle, index) => {
            const image = toRefImage(angle);
            if (!image) {
                throw new Error(`集合 ${collection} 的条目 ${id} 第 ${index + 1} 个角度缺少图片`);
            }
            return {
                ...(angle.zh ? { label: angle.zh } : {}),
                ...(angle.en ? { labelEn: angle.en } : {}),
                thumb: image.thumb,
                original: image.original,
            };
        });
    }

    return {
        id,
        collection,
        title: row.ti || row.zh || row.en || id,
        zh: row.zh || undefined,
        en: row.en || undefined,
        ja: row.ja || undefined,
        category: row.cat || row.line || row.sec || undefined,
        tags: row.kw ? String(row.kw).split(/\s+/).filter(Boolean) : undefined,
        images,
        angles,
    };
}

function buildCollections() {
    const result = [];
    let total = 0;
    for (const meta of COLLECTIONS) {
        const file = path.join(CATALOG_DIR, meta.file);
        const rows = readJson(file);
        if (!Array.isArray(rows)) {
            throw new Error(`集合目录不是数组：${file}`);
        }
        const items = rows.map((row) => buildRefItem(row, meta.id));
        result.push({ meta: { id: meta.id, title: meta.title, count: items.length }, items });
        total += items.length;
    }
    return { collections: result, total };
}

function buildPrompts() {
    // params 原样保留上游字段（含 note），note 另行提取供 UI 单独展示。
    return PROMPTS.map((entry) => {
        const prompt = fs.readFileSync(path.join(PROMPTS_DIR, `${entry.id}.txt`), "utf8");
        const params = readJson(path.join(PROMPTS_DIR, `${entry.id}.params.json`));
        const note = typeof params.note === "string" ? params.note : undefined;
        return {
            id: entry.id,
            title: entry.title,
            note,
            params,
            prompt,
        };
    });
}

function loadersSource() {
    const lines = [
        "// 由 scripts/build-data.mjs 生成，请勿手改。",
        'import type { CollectionId, RefItem } from "../../types";',
        "",
        "export const collectionLoaders: Record<CollectionId, () => Promise<RefItem[]>> = {",
        ...COLLECTIONS.map(
            (collection) =>
                `    ${collection.id}: () => import("./${collection.id}.json").then((module) => module.default as unknown as RefItem[]),`,
        ),
        "};",
        "",
    ];
    return lines.join("\n");
}

function writeJson(file, value, pretty = false) {
    fs.writeFileSync(file, `${JSON.stringify(value, null, pretty ? 2 : 0)}\n`);
}

function main() {
    checkSources();

    const { items: gallery, tierCounts, unmatched } = buildGallery();
    const { collections, total: collectionTotal } = buildCollections();
    const prompts = buildPrompts();

    assertCount("gallery", gallery.length, EXPECTED.gallery);
    assertCount("collections", collectionTotal, EXPECTED.collections);
    assertCount("prompts", prompts.length, EXPECTED.prompts);
    if (unmatched.size > 0) {
        throw new Error(`存在 ${unmatched.size} 个未匹配的姿势分级组合：\n${[...unmatched].map((item) => `  - ${item}`).join("\n")}`);
    }

    const generatedAt = new Date().toISOString();
    const collectionIndex = collections.map((collection) => collection.meta);
    const meta = {
        generatedAt,
        gallery: gallery.length,
        collections: collectionTotal,
        prompts: prompts.length,
        sources: {
            gallery: "qwen21-nsfw-pose-skill/pose_library/gallery_poses/catalog.json",
            collections: "qwen21-nsfw-pose-skill/reference_library/catalog",
            prompts: "qwen21-nsfw-pose-skill/prompts",
        },
    };

    fs.mkdirSync(OUT_COLLECTIONS_DIR, { recursive: true });
    writeJson(path.join(OUT_DIR, "gallery.json"), gallery);
    writeJson(path.join(OUT_COLLECTIONS_DIR, "index.json"), collectionIndex, true);
    for (const collection of collections) {
        writeJson(path.join(OUT_COLLECTIONS_DIR, `${collection.meta.id}.json`), collection.items);
    }
    fs.writeFileSync(path.join(OUT_COLLECTIONS_DIR, "loaders.ts"), loadersSource());
    writeJson(path.join(OUT_DIR, "prompts.json"), prompts);
    writeJson(path.join(OUT_DIR, "meta.json"), meta, true);

    console.log("[build-data] 生成完成");
    console.log("  src/data/gallery.json".padEnd(40) + ` ${gallery.length}`);
    for (const collection of collections) {
        console.log(`  src/data/collections/${collection.meta.id}.json`.padEnd(40) + ` ${collection.meta.count}`);
    }
    console.log("  src/data/collections/index.json".padEnd(40) + ` ${collectionIndex.length}`);
    console.log("  src/data/collections/loaders.ts".padEnd(40) + ` ${collections.length} 个静态 loader`);
    console.log("  src/data/prompts.json".padEnd(40) + ` ${prompts.length}`);
    console.log("  src/data/meta.json".padEnd(40) + ` generatedAt=${generatedAt}`);
    console.log(`[build-data] tier 分布：L0=${tierCounts.L0} L1=${tierCounts.L1} L2=${tierCounts.L2} L3=${tierCounts.L3}`);
    console.log(`[build-data] 未匹配姿势分级组合：${unmatched.size}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    try {
        main();
    } catch (error) {
        console.error(`[build-data] 错误：${error.message}`);
        process.exitCode = 1;
    }
}
