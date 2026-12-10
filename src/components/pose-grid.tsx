import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@infinite-canvas/plugin-sdk/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@infinite-canvas/plugin-sdk/ui/select";
import type { PoseAngleKey, PoseFiltersValue, PoseGroup, PoseItem, Tier } from "../types";
import { imageUrl } from "../lib/image-source";
import { ALL, POSE_ANGLES, POSE_TIERS, cx, formatCount, isPairPose } from "./helpers";
import { Media } from "./media";

// 定义已集中在 types.ts，这里只做转发，保持既有 import 路径可用。
export { EMPTY_POSE_FILTERS } from "../types";
export type { PoseFiltersValue } from "../types";

/** 五个视角的固定顺序与窄卡短标签；数据缺失的视角自动跳过。 */
const ANGLE_ORDER = new Map<PoseAngleKey, number>(POSE_ANGLES.map((angle, index) => [angle.value, index]));
const ANGLE_SHORT: Record<PoseAngleKey, string> = { front: "正", diag: "斜", side: "侧", high: "俯", low: "仰" };

function isDirty(filters: PoseFiltersValue): boolean {
    return Boolean(filters.keyword.trim()) || filters.family !== ALL || filters.category !== ALL || filters.tiers.length > 0;
}

function orderedAngles(group: PoseGroup): PoseItem[] {
    return [...group.angles].sort((left, right) => {
        return (ANGLE_ORDER.get(left.angleKey) ?? POSE_ANGLES.length) - (ANGLE_ORDER.get(right.angleKey) ?? POSE_ANGLES.length);
    });
}

function angleLabel(key: PoseAngleKey, fallback: string): string {
    return POSE_ANGLES.find((angle) => angle.value === key)?.label ?? fallback;
}

/** 姿势与参考筛选共用的下拉：Radix Select 不收空串，"全部"用 ALL 哨兵。 */
export function SelectField({ label, value, options, placeholder, disabled, onChange }: {
    label: string;
    value: string;
    options: string[];
    placeholder: string;
    disabled?: boolean;
    onChange: (value: string) => void;
}) {
    return <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger aria-label={label} className="pose-select" disabled={disabled}>
            <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper" align="start" className="pose-select-content">
            <SelectItem value={ALL}>{placeholder}</SelectItem>
            {options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
        </SelectContent>
    </Select>;
}

export function PoseFilters({ filters, families, categories, onFiltersChange, onReset, loading }: {
    filters: PoseFiltersValue;
    families: string[];
    categories: string[];
    onFiltersChange: (next: PoseFiltersValue) => void;
    onReset?: () => void;
    loading?: boolean;
}) {
    const update = (patch: Partial<PoseFiltersValue>) => onFiltersChange({ ...filters, ...patch });
    const toggleTier = (tier: Tier) => {
        const next = filters.tiers.includes(tier) ? filters.tiers.filter((value) => value !== tier) : [...filters.tiers, tier];
        update({ tiers: next });
    };
    return <div className="pose-filters" role="group" aria-label="姿势筛选">
        <div className="pose-search">
            <Search aria-hidden="true" className="pose-search-icon" />
            <Input
                className="pose-search-input"
                type="search"
                value={filters.keyword}
                placeholder="搜索姿势名、体系或分类"
                aria-label="搜索姿势"
                onChange={(event) => update({ keyword: event.currentTarget.value })}
            />
            {filters.keyword ? <button type="button" className="pose-search-clear" aria-label="清空搜索" onClick={() => update({ keyword: "" })}>
                <X aria-hidden="true" />
            </button> : null}
        </div>
        <div className="pose-filter-grid">
            <SelectField
                label="姿势体系"
                value={filters.family}
                placeholder="全部体系"
                options={families}
                onChange={(family) => update({ family, category: ALL })}
            />
            <SelectField
                label="姿势分类"
                value={filters.category}
                placeholder="全部分类"
                options={categories}
                disabled={!categories.length}
                onChange={(category) => update({ category })}
            />
        </div>
        <div className="pose-tier-row">
            <span className="pose-tier-label">
                <SlidersHorizontal aria-hidden="true" className="pose-tier-icon" />
                L 级
            </span>
            <div className="pose-tier-group" role="group" aria-label="L 级筛选">
                {POSE_TIERS.map((tier) => {
                    const active = filters.tiers.includes(tier);
                    return <button
                        key={tier}
                        type="button"
                        className="pose-tier-chip"
                        data-tier={tier}
                        aria-pressed={active}
                        onClick={() => toggleTier(tier)}
                    >{tier}</button>;
                })}
            </div>
            <button type="button" className="pose-tier-all" aria-pressed={filters.tiers.length === 0} onClick={() => update({ tiers: [] })}>全部</button>
            {isDirty(filters) && onReset ? <button type="button" className="pose-filter-reset" onClick={onReset} disabled={loading}>重置</button> : null}
        </div>
    </div>;
}

/**
 * 组卡：封面（正面优先）+ L 级 + 双人标记 + 名称 + 一排视角 chip。
 * 窄宽度只显示短标签，容器 ≥380px 时展开全称与微缩图（见 library.css 的容器查询）。
 */
export function PoseGroupCard({ group, onOpen }: { group: PoseGroup; onOpen: (item: PoseItem) => void }) {
    const angles = orderedAngles(group);
    const cover = angles.find((item) => item.angleKey === "front") ?? angles[0];
    if (!cover) return null;
    const pair = isPairPose(cover);

    return <li className="pose-group-item">
        <article className="pose-group-card">
            <div className="pose-group-frame">
                <Media src={cover.thumb} alt={group.name} className="pose-card-media" />
                <span className="pose-card-tier" data-tier={group.tier}>{group.tier}</span>
                {pair ? <span className="pose-card-pair">双人</span> : null}
                <button
                    type="button"
                    className="pose-group-hit"
                    aria-label={`查看姿势：${group.name}，${group.family}，${group.tier}`}
                    onClick={() => onOpen(cover)}
                />
            </div>
            <p className="pose-group-name" title={group.name}>{group.name}</p>
            <ul className="pose-group-angles" aria-label={`${group.name}的视角`}>
                {angles.map((item) => {
                    const label = angleLabel(item.angleKey, item.angle);
                    return <li key={item.id}>
                        <button
                            type="button"
                            className="pose-group-angle"
                            aria-label={`查看${label}视角：${group.name}`}
                            title={`${label} · ${item.name}`}
                            onClick={() => onOpen(item)}
                        >
                            <span className="pose-group-angle-short" aria-hidden="true">{ANGLE_SHORT[item.angleKey] ?? label}</span>
                            <span className="pose-group-angle-full" aria-hidden="true">
                                <span className="pose-group-angle-thumb">
                                    <img
                                        src={imageUrl(item.thumb)}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        draggable={false}
                                        onError={(event) => { event.currentTarget.hidden = true; }}
                                    />
                                </span>
                                <span className="pose-group-angle-label">{label}</span>
                            </span>
                        </button>
                    </li>;
                })}
            </ul>
        </article>
    </li>;
}

export function PoseGroupGrid({ groups, onOpen }: { groups: PoseGroup[]; onOpen: (item: PoseItem) => void }) {
    return <ul className="pose-group-grid">
        {groups.map((group) => <PoseGroupCard key={group.id} group={group} onOpen={onOpen} />)}
    </ul>;
}

export type PoseTabProps = {
    groups: PoseGroup[];
    totalGroups?: number;
    totalAngles?: number;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    filters: PoseFiltersValue;
    families: string[];
    categories: string[];
    onFiltersChange: (next: PoseFiltersValue) => void;
    onReset?: () => void;
    onOpen: (item: PoseItem) => void;
};

export function PoseSection({ groups, totalGroups, totalAngles, loading, error, onRetry, filters, families, categories, onFiltersChange, onReset, onOpen }: PoseTabProps) {
    const filtered = isDirty(filters);
    const shownAngles = filtered ? groups.reduce((total, group) => total + group.angles.length, 0) : totalAngles ?? groups.reduce((total, group) => total + group.angles.length, 0);

    return <>
        <PoseFilters filters={filters} families={families} categories={categories} onFiltersChange={onFiltersChange} onReset={onReset} loading={loading} />
        <div className="pose-result-bar">
            <p className="pose-result-count" aria-live="polite">
                {error ? "载入失败" : loading ? "正在载入姿势…" : <>
                    共 <strong>{formatCount(groups.length)}</strong> 组 · <strong>{formatCount(shownAngles)}</strong> 个视角
                    {filtered && totalGroups !== undefined && totalGroups !== groups.length ? ` / ${formatCount(totalGroups)} 组` : ""}
                </>}
            </p>
            {!error && groups.length ? <span className="pose-result-hint">点封面看大图，点角度直达视角</span> : null}
        </div>
        {error ? <ErrorState message={error} onRetry={onRetry} /> : null}
        {loading ? <PoseSkeleton /> : !error ? (groups.length
            ? <PoseGroupGrid groups={groups} onOpen={onOpen} />
            : <EmptyState title="没有符合条件的姿势" hint="调整体系、分类或 L 级筛选，或清空搜索关键词。" />) : null}
    </>;
}

export function PoseSkeleton({ count = 6 }: { count?: number }) {
    return <ul className={cx("pose-group-grid", "pose-group-grid-skeleton")} aria-hidden="true">
        {Array.from({ length: count }, (_, index) => <li key={index} className="pose-group-item">
            <div className="pose-group-card pose-group-card-skeleton">
                <div className="pose-skeleton pose-skeleton-frame" />
                <div className="pose-skeleton pose-skeleton-line" />
                <div className="pose-skeleton pose-skeleton-chips" />
            </div>
        </li>)}
    </ul>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return <div className="pose-error" role="alert">
        <p className="pose-error-text">{message}</p>
        {onRetry ? <button type="button" className="pose-error-retry" onClick={onRetry}>重试</button> : null}
    </div>;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
    return <div className="pose-empty">
        <p className="pose-empty-title">{title}</p>
        {hint ? <p className="pose-empty-hint">{hint}</p> : null}
    </div>;
}
