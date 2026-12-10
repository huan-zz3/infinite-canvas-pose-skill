import { useCallback, useEffect, useMemo, useState } from "react";
import type { PluginContext } from "@infinite-canvas/plugin-sdk";
import {
    EMPTY_POSE_FILTERS,
    type CollectionId,
    type PoseFiltersValue,
    type PoseItem,
    type RefItem,
} from "../types";
import {
    EMPTY_REF_FILTERS,
    type DetailAction,
    type DetailData,
    type LibraryTab,
    type RefFiltersValue,
} from "../components";
import { ALL } from "../components/helpers";
import {
    buildTrayEntry,
    collectionList,
    filterRefs,
    groupPoses,
    loadCollection,
    loadGallery,
    poseCategories,
    poseFamilies,
    poseGroupAngles,
    prompts,
    refCategories,
    refSlotOf,
    refTags,
} from "./data";
import { hydrateTray, setTrayEntry, useTray } from "./tray-store";

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function describeLoadError(label: string, error: unknown): string {
    console.error(`[infinite-canvas-pose-skill] ${label}加载失败。`, error);
    return `${label}加载失败：${errorMessage(error)}`;
}

/**
 * 页面与画布侧栏共用的受控状态：筛选、集合切换、详情与托盘。
 * 组件只接收 props，异步与数据缓存都留在容器层。
 */
export function useLibraryData(ctx: PluginContext) {
    const [tab, setTab] = useState<LibraryTab>("pose");
    const [poseFilters, setPoseFilters] = useState<PoseFiltersValue>(EMPTY_POSE_FILTERS);
    const [refFilters, setRefFilters] = useState<RefFiltersValue>(EMPTY_REF_FILTERS);
    const [activeCollection, setActiveCollectionState] = useState<CollectionId>(collectionList[0].id);
    const [detail, setDetail] = useState<DetailData | null>(null);

    const [poses, setPoses] = useState<PoseItem[] | null>(null);
    const [poseLoading, setPoseLoading] = useState(true);
    const [poseError, setPoseError] = useState<string | null>(null);
    const [poseAttempt, setPoseAttempt] = useState(0);

    const [refs, setRefs] = useState<{ collection: CollectionId; items: RefItem[] } | null>(null);
    const [refLoading, setRefLoading] = useState(false);
    const [refError, setRefError] = useState<string | null>(null);
    const [refAttempt, setRefAttempt] = useState(0);

    const tray = useTray();

    useEffect(() => {
        void hydrateTray(ctx);
    }, [ctx]);

    useEffect(() => {
        let cancelled = false;
        setPoseLoading(true);
        setPoseError(null);
        loadGallery()
            .then((items) => {
                if (cancelled || ctx.signal.aborted) return;
                setPoses(items);
            })
            .catch((error) => {
                if (cancelled || ctx.signal.aborted) return;
                setPoseError(describeLoadError("姿势图集", error));
            })
            .finally(() => {
                if (!cancelled && !ctx.signal.aborted) setPoseLoading(false);
            });
        return () => { cancelled = true; };
    }, [ctx, poseAttempt]);

    useEffect(() => {
        if (tab !== "reference") return;
        let cancelled = false;
        setRefLoading(true);
        setRefError(null);
        loadCollection(activeCollection)
            .then((items) => {
                if (cancelled || ctx.signal.aborted) return;
                setRefs({ collection: activeCollection, items });
            })
            .catch((error) => {
                if (cancelled || ctx.signal.aborted) return;
                setRefError(describeLoadError("参考集合", error));
            })
            .finally(() => {
                if (!cancelled && !ctx.signal.aborted) setRefLoading(false);
            });
        return () => { cancelled = true; };
    }, [ctx, tab, activeCollection, refAttempt]);

    const changeTab = useCallback((next: LibraryTab) => {
        setTab(next);
        setDetail(null);
    }, []);

    const selectCollection = useCallback((id: CollectionId) => {
        setActiveCollectionState(id);
        setRefFilters(EMPTY_REF_FILTERS);
        setRefError(null);
        setDetail(null);
    }, []);

    const poseGroups = useMemo(() => (poses ? groupPoses(poses, poseFilters) : []), [poses, poseFilters]);
    const poseGroupTotal = useMemo(
        () => (poses ? new Set(poses.map((item) => item.group)).size : undefined),
        [poses],
    );
    const poseFamilyOptions = useMemo(() => poseFamilies(poses ?? []), [poses]);
    const poseCategoryOptions = useMemo(
        () => poseCategories(poseFilters.family === ALL ? undefined : poseFilters.family, poses ?? []),
        [poses, poseFilters.family],
    );
    // 当前详情所属组的全部视角（不受筛选影响），供详情内切换视角。
    const poseSiblings = useMemo(
        () => (detail?.kind === "pose" && poses ? poseGroupAngles(poses, detail.item.group) : []),
        [detail, poses],
    );

    const refsReady = refs && refs.collection === activeCollection ? refs.items : null;
    const refItems = useMemo(() => (refsReady ? filterRefs(refsReady, refFilters) : []), [refsReady, refFilters]);
    const refCategoryOptions = useMemo(() => refCategories(refsReady ?? []), [refsReady]);
    const refTagOptions = useMemo(() => refTags(refsReady ?? []), [refsReady]);

    const referenceTotal = useMemo(
        () => collectionList.reduce((total, collection) => total + collection.count, 0),
        [],
    );

    const addToTray = useCallback((action: DetailAction) => {
        const entry = action.kind === "pose"
            ? buildTrayEntry("pose", action.item)
            : buildTrayEntry("ref", action.item, action.imageIndex);
        setTrayEntry(entry);
    }, []);

    const addedToTray = useMemo(() => {
        if (!detail) return false;
        if (detail.kind === "pose") return tray.pose?.source === "pose" && tray.pose.id === detail.item.id;
        const entry = tray[refSlotOf(detail.item.collection)];
        return entry?.source === "ref" && entry.id === detail.item.id;
    }, [detail, tray]);

    return {
        tab,
        changeTab,
        detail,
        setDetail,
        tray,
        addedToTray,
        addToTray,
        counts: {
            pose: poses?.length,
            reference: referenceTotal,
            prompt: prompts.length,
        },
        pose: {
            groups: poseGroups,
            totalGroups: poseGroupTotal,
            totalAngles: poses?.length,
            loading: poseLoading,
            error: poseError,
            onRetry: () => setPoseAttempt((value) => value + 1),
            filters: poseFilters,
            families: poseFamilyOptions,
            categories: poseCategoryOptions,
            onFiltersChange: setPoseFilters,
            onReset: () => setPoseFilters(EMPTY_POSE_FILTERS),
            onOpen: (item: PoseItem) => setDetail({ kind: "pose", item }),
            siblings: poseSiblings,
        },
        reference: {
            items: refItems,
            collections: collectionList,
            activeCollection,
            onCollectionChange: selectCollection,
            filters: refFilters,
            categories: refCategoryOptions,
            tags: refTagOptions,
            onFiltersChange: setRefFilters,
            loading: refLoading || (!refsReady && !refError),
            error: refError,
            onRetry: () => setRefAttempt((value) => value + 1),
        },
        prompt: {
            items: prompts,
        },
    };
}
