import { Search, X } from "lucide-react";
import { Input } from "@infinite-canvas/plugin-sdk/ui/input";
import type { CollectionId, CollectionMeta, RefItem } from "../types";
import { ALL, cx, formatCount } from "./helpers";
import { Media } from "./media";
import { EmptyState, ErrorState, SelectField } from "./pose-grid";

export type RefFiltersValue = {
    keyword: string;
    category: string;
    tag: string;
};

export const EMPTY_REF_FILTERS: RefFiltersValue = { keyword: "", category: ALL, tag: ALL };

function activeFilterCount(filters: RefFiltersValue): number {
    return (filters.keyword.trim() ? 1 : 0) + (filters.category !== ALL ? 1 : 0) + (filters.tag !== ALL ? 1 : 0);
}

export function CollectionSwitcher({ collections, active, onSelect }: {
    collections: CollectionMeta[];
    active: CollectionId;
    onSelect: (id: CollectionId) => void;
}) {
    // 窄容器横向滚动；宽容器自动换行成一排标签。
    return <div className="pose-collections">
        <div className="pose-collection-scroll" role="group" aria-label="参考图集合">
            {collections.map((collection) => <button
                key={collection.id}
                type="button"
                className="pose-collection"
                aria-pressed={collection.id === active}
                data-active={collection.id === active || undefined}
                onClick={() => onSelect(collection.id)}
            >
                <span className="pose-collection-title">{collection.title}</span>
                <span className="pose-collection-count">{formatCount(collection.count)}</span>
            </button>)}
        </div>
    </div>;
}

export function RefFilters({ filters, categories, tags, onFiltersChange }: {
    filters: RefFiltersValue;
    categories: string[];
    tags: string[];
    onFiltersChange: (next: RefFiltersValue) => void;
}) {
    const update = (patch: Partial<RefFiltersValue>) => onFiltersChange({ ...filters, ...patch });
    return <div className="pose-filters" role="group" aria-label="参考筛选">
        <div className="pose-search">
            <Search aria-hidden="true" className="pose-search-icon" />
            <Input
                className="pose-search-input"
                type="search"
                value={filters.keyword}
                placeholder="搜索标题、描述或标签"
                aria-label="搜索参考条目"
                onChange={(event) => update({ keyword: event.currentTarget.value })}
            />
            {filters.keyword ? <button type="button" className="pose-search-clear" aria-label="清空搜索" onClick={() => update({ keyword: "" })}>
                <X aria-hidden="true" />
            </button> : null}
        </div>
        <div className="pose-filter-grid">
            <SelectField label="参考分类" value={filters.category} placeholder="全部分类" options={categories} disabled={!categories.length} onChange={(category) => update({ category })} />
            <SelectField label="参考标签" value={filters.tag} placeholder="全部标签" options={tags} disabled={!tags.length} onChange={(tag) => update({ tag })} />
            {activeFilterCount(filters) ? <button type="button" className="pose-filter-reset pose-filter-reset-inline" onClick={() => onFiltersChange(EMPTY_REF_FILTERS)}>清除筛选</button> : null}
        </div>
    </div>;
}

export function RefCard({ item, onOpen }: { item: RefItem; onOpen: (item: RefItem) => void }) {
    const thumb = item.angles?.[0]?.thumb || item.images.thumb || item.images.original;
    const angleCount = item.angles?.length ?? 0;
    return <li className="pose-grid-item">
        <div className="pose-card">
            <span className="pose-card-frame">
                <Media src={thumb} alt={item.title} className="pose-card-media" />
                {angleCount > 1 ? <span className="pose-card-angle-count">{angleCount} 视角</span> : null}
            </span>
            <span className="pose-card-meta">
                <span className="pose-card-name" title={item.title}>{item.title}</span>
                {item.category ? <span className="pose-card-sub">{item.category}</span> : null}
            </span>
            <button
                type="button"
                className="pose-card-hit"
                aria-label={`查看参考：${item.title}${item.category ? `，${item.category}` : ""}`}
                onClick={() => onOpen(item)}
            />
        </div>
    </li>;
}

export function RefSkeleton({ count = 12 }: { count?: number }) {
    return <ul className="pose-grid pose-grid-ref" aria-hidden="true">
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

export function RefSection({ items, collections, activeCollection, onCollectionChange, filters, categories, tags, onFiltersChange, loading, error, onRetry, onOpen }: {
    items: RefItem[];
    collections: CollectionMeta[];
    activeCollection: CollectionId;
    onCollectionChange: (id: CollectionId) => void;
    filters: RefFiltersValue;
    categories: string[];
    tags: string[];
    onFiltersChange: (next: RefFiltersValue) => void;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    onOpen: (item: RefItem) => void;
}) {
    const collection = collections.find((entry) => entry.id === activeCollection);
    return <>
        <CollectionSwitcher collections={collections} active={activeCollection} onSelect={onCollectionChange} />
        <RefFilters filters={filters} categories={categories} tags={tags} onFiltersChange={onFiltersChange} />
        <div className="pose-result-bar">
            <p className="pose-result-count" aria-live="polite">
                {error
                    ? "载入失败"
                    : loading
                        ? `正在载入${collection?.title ?? "参考"}…`
                        : <>共 <strong>{formatCount(items.length)}</strong> 条{collection ? ` · ${collection.title}` : ""}</>}
            </p>
        </div>
        {error ? <ErrorState message={error} onRetry={onRetry} /> : null}
        {loading ? <RefSkeleton /> : !error ? (items.length
            ? <ul className={cx("pose-grid", "pose-grid-ref")}>
                {items.map((item) => <RefCard key={item.id} item={item} onOpen={onOpen} />)}
            </ul>
            : <EmptyState title={activeFilterCount(filters) ? "没有符合条件的条目" : "该集合暂无条目"} hint={activeFilterCount(filters) ? "试试清空搜索或筛选条件。" : "换一个集合看看。"} />) : null}
    </>;
}
