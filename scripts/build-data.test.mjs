import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { angleKeyOf, poseImageUrl, refImageUrl, tierFor } from "./build-data.mjs";

test("tierFor 覆盖 8 条显式映射", () => {
    const cases = [
        ["上半身单人", "可爱系", "L0"],
        ["上半身单人", "挤胸・强调事业线系", "L2"],
        ["上半身单人", "性感・大胆系", "L2"],
        ["全身单人・标准系", "站姿", "L1"],
        ["全身单人・性感系", "特殊", "L3"],
        ["全身单人・性感系", "站姿", "L2"],
        ["双人缠绵", "贴脸系", "L2"],
        ["双人缠绵", "正常位（传教士）", "L3"],
    ];
    for (const [family, category, tier] of cases) {
        assert.equal(tierFor(family, category), tier, `${family} / ${category}`);
    }
});

test("tierFor 对未匹配组合回退到 L1", () => {
    assert.equal(tierFor("未知体系", "未知分类"), "L1");
    assert.equal(tierFor("上半身单人", "未知分类"), "L1");
    assert.equal(tierFor("", ""), "L1");
});

test("angleKeyOf 映射 5 个中文角度", () => {
    assert.equal(angleKeyOf("正面", "x"), "front");
    assert.equal(angleKeyOf("斜侧", "x"), "diag");
    assert.equal(angleKeyOf("侧面", "x"), "side");
    assert.equal(angleKeyOf("俯视", "x"), "high");
    assert.equal(angleKeyOf("仰视", "x"), "low");
});

test("angleKeyOf 在角度缺失时使用 id 后缀", () => {
    assert.equal(angleKeyOf("", "full_sexy_P001_front"), "front");
    assert.equal(angleKeyOf("", "full_sexy_P001_diag"), "diag");
    assert.equal(angleKeyOf("", "full_sexy_P001_side"), "side");
    assert.equal(angleKeyOf("", "full_sexy_P001_high"), "high");
    assert.equal(angleKeyOf("", "full_sexy_P001_low"), "low");
});

test("poseImageUrl 拼接基址并编码中文与空格", () => {
    assert.equal(
        poseImageUrl("thumbs/中文 图 1.jpg"),
        "https://ai-pose-gallery.anhao.app/thumbs/%E4%B8%AD%E6%96%87%20%E5%9B%BE%201.jpg",
    );
    assert.equal(
        poseImageUrl("img/full_sexy_P001_front.png"),
        "https://ai-pose-gallery.anhao.app/img/full_sexy_P001_front.png",
    );
});

test("refImageUrl 拼接基址、编码中文并保留绝对 URL", () => {
    assert.equal(
        refImageUrl("c/t/SPR-0001.webp"),
        "https://pwimg.0vo.pro/c/t/SPR-0001.webp",
    );
    assert.equal(
        refImageUrl("o/c/服装 1.png"),
        "https://pwimg.0vo.pro/o/c/%E6%9C%8D%E8%A3%85%201.png",
    );
    assert.equal(
        refImageUrl("https://charadb-2fi.pages.dev/thumb/H001.webp"),
        "https://charadb-2fi.pages.dev/thumb/H001.webp",
    );
});

test("loaders.ts 为 10 个集合生成静态 import", () => {
    const file = new URL("../src/data/collections/loaders.ts", import.meta.url);
    const source = fs.readFileSync(file, "utf8");
    assert.match(source, /import type \{ CollectionId, RefItem \} from "\.\.\/\.\.\/types";/);
    assert.match(
        source,
        /export const collectionLoaders: Record<CollectionId, \(\) => Promise<RefItem\[\]>> = \{/,
    );

    const ids = ["portrait", "costume", "anime", "dynasty", "hair", "expression", "scene", "light", "prop", "furniture"];
    const lineOf = (id) =>
        `${id}: () => import("./${id}.json").then((module) => module.default as unknown as RefItem[]),`;
    for (const id of ids) {
        assert.ok(source.includes(lineOf(id)), id);
    }
    const importLines = source.split("\n").filter((line) => line.includes("import(\"./"));
    assert.equal(importLines.length, 10);
});
