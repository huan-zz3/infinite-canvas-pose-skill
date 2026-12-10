import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@infinite-canvas/plugin-sdk/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@infinite-canvas/plugin-sdk/ui/select";
import type { PoseAngleKey, PoseItem, Tier } from "../types";
import { ALL, POSE_ANGLES, POSE_TIERS, cx, formatCount, isPairPose } from "./helpers";
import { Media } from "./media";

export type PoseFiltersValue = {
    keyword: string;
    group: string;
    category: string;
    angle: PoseAngleKey | typeof ALL;
    tiers: Tier[];
};

export const EMPTY_POSE_FILTERS: PoseFiltersValue = { keyword: "", group: ALL, category: ALL, angle: ALL, tiers: [] };

function isDirty(filters: PoseFiltersValue): boolean {
    return Boolean(filters.keyword.trim()) || filters.group !== ALL || filters.category !== ALL || filters.angle !== ALL || filters.tiers.length > 0;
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

export function PoseFilters({ filters, groups, categories, onFiltersChange, onReset, loading }: {
    filters: PoseFiltersValue;
    groups: string[];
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
                value={filters.group}
                placeholder="全部体系"
                options={groups}
                onChange={(group) => update({ group, category: ALL })}
            />
            <SelectField
                label="姿势分类"
                value={filters.category}
                placeholder="全部分类"
                options={categories}
                disabled={!categories.length}
                onChange={(category) => update({ category })}
            />
            <Select value={filters.angle} onValueChange={(value) => update({ angle: value as PoseFiltersValue["angle"] })}>
                <SelectTrigger aria-label="拍摄角度" className="pose-select">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="start" className="pose-select-content">
                    <SelectItem value={ALL}>全部角度</SelectItem>
                    {POSE_ANGLES.map((angle) => <SelectItem key={angle.value} value={angle.value}>{angle.label}</SelectItem>)}
                </SelectContent>
            </Select>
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

export function PoseCard({ item, onOpen }: { item: PoseItem; onOpen: (item: PoseItem) => void }) {
    const pair = isPairPose(item);
    // 卡片本体不是按钮：图片失败态里的「重试」需要独立可点，用覆盖层按钮承载选择。
    return <li className="pose-grid-item">
        <div className="pose-card">
            <span className="pose-card-frame">
                <Media src={item.thumb} alt={item.name} className="pose-card-media" />
                <span className="pose-card-tier" data-tier={item.tier}>{item.tier}</span>
                {pair ? <span className="pose-card-pair">双人</span> : null}
            </span>
            <span className="pose-card-meta">
                <span className="pose-card-name" title={item.name}>{item.name}</span>
                <span className="pose-card-sub">{item.angle}</span>
            </span>
            <button
                type="button"
                className="pose-card-hit"
                aria-label={`查看姿势：${item.name}，${item.angle}，${item.tier}`}
                onClick={() => onOpen(item)}
            />
        </div>
    </li>;
}

export function PoseGrid({ items, onOpen }: { items: PoseItem[]; onOpen: (item: PoseItem) => void }) {
    return <ul className={cx("pose-grid", "pose-grid-pose")}>
        {items.map((item) => <PoseCard key={item.id} item={item} onOpen={onOpen} />)}
    </ul>;
}

export function PoseSection({ items, total, loading, error, onRetry, filters, groups, categories, onFiltersChange, onReset, onOpen }: {
    items: PoseItem[];
    total?: number;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    filters: PoseFiltersValue;
    groups: string[];
    categories: string[];
    onFiltersChange: (next: PoseFiltersValue) => void;
    onReset?: () => void;
    onOpen: (item: PoseItem) => void;
}) {
    return <>
        <PoseFilters filters={filters} groups={groups} categories={categories} onFiltersChange={onFiltersChange} onReset={onReset} loading={loading} />
        <div className="pose-result-bar">
            <p className="pose-result-count" aria-live="polite">
                {error ? "载入失败" : loading ? "正在载入姿势…" : <>共 <strong>{formatCount(items.length)}</strong> 条{total !== undefined && total !== items.length ? ` / ${formatCount(total)}` : ""}</>}
            </p>
            {!error && items.length ? <span className="pose-result-hint">点击卡片查看大图</span> : null}
        </div>
        {error ? <ErrorState message={error} onRetry={onRetry} /> : null}
        {loading ? <PoseSkeleton /> : !error ? (items.length
            ? <PoseGrid items={items} onOpen={onOpen} />
            : <EmptyState title="没有符合条件的姿势" hint="调整体系、分类或角度下拉，或清空搜索关键词。" />) : null}
    </>;
}

export function PoseSkeleton({ count = 12 }: { count?: number }) {
    return <ul className={cx("pose-grid", "pose-grid-pose")} aria-hidden="true">
        {Array.from({ length: count }, (_, index) => <li key={index} className="pose-grid-item">
            <div className="pose-card pose-card-skeleton">
                <div className="pose-skeleton pose-skeleton-frame" />
                <div className="pose-card-meta">
                    <div className="pose-skeleton pose-skeleton-line" />
                    <div className="pose-skeleton pose-skeleton-line pose-skeleton-line-short" />
                </div>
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
