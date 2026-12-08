import type {
  AnnotationNote,
  DtcgVariantFile,
  FlowEdge,
  Screen,
  StrataDiagnostic,
  StructureNode,
} from "@strata-ui/ir-schema";
import {
  AlertTriangle,
  CheckCircle2,
  Hash,
  Link2,
  Palette,
  Plus,
  ShieldAlert,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ANNOTATION_META, getNodeFriendlyLabel } from "../ko-labels";
import {
  type QuickSketchKind,
  analyzeScreenGuard,
  buildQuickNode,
  collectScreenNodeSet,
  extractThemeTokens,
  orderScreensByFlow,
} from "../sketch-helpers";
import { type PreviewState, useStudioStore } from "../store";
import { BriefSketchModal } from "./BriefSketchModal";
import { CodeExportView } from "./CodeExportView";
import { OverlayDetachedFrame, WireframePreview } from "./WireframePreview";

interface MeasuredWire {
  id: string;
  triggerUid: string;
  kind: "edge" | "ui_state";
  edgeKind?: string;
  label: string;
  d: string;
  x1: number;
  y1: number;
  labelX: number;
  labelY: number;
}

const SKETCH_BUTTONS: Array<{ kind: QuickSketchKind; label: string }> = [
  { kind: "button", label: "+ 버튼" },
  { kind: "card", label: "+ 카드" },
  { kind: "input", label: "+ 입력칸" },
  { kind: "banner", label: "+ 안내배너" },
  { kind: "drawer", label: "+ 서랍" },
];

function PrototypeWireframeBoard({
  screens,
  nodes,
  edges,
  graphNodes,
  entryScreenId,
  globalNavScreenIds,
  activeScreenId,
  activeVariant,
  previewState,
  selectedNodeUid,
  selectedEdgeId,
  selectedScreenThemed,
  wiringFromUid,
  annotations,
  diagnostics,
  showGlobalNav,
  zoom,
  onSelectScreen,
  onSelectNode,
  onOpenNote,
  onSelectEdge,
  onStartWire,
  onCompleteWireToScreen,
  onInlineEdit,
  onQuickSketchAdd,
  onFixDeadEnd,
  onRemoveAnnotation,
}: {
  screens: Screen[];
  nodes: Record<string, StructureNode>;
  edges: FlowEdge[];
  graphNodes: Record<string, { terminal?: boolean }>;
  entryScreenId: string;
  globalNavScreenIds: string[];
  activeScreenId: string;
  activeVariant: DtcgVariantFile;
  previewState: PreviewState;
  selectedNodeUid: string | null;
  selectedEdgeId: string | null;
  selectedScreenThemed: boolean;
  wiringFromUid: string | null;
  annotations: AnnotationNote[];
  diagnostics: StrataDiagnostic[];
  showGlobalNav: boolean;
  zoom: number;
  onSelectScreen: (screenId: string, rootUid: string) => void;
  onSelectNode: (screenId: string, uid: string) => void;
  onOpenNote: (screenId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  onStartWire: (uid: string) => void;
  onCompleteWireToScreen: (targetScreenId: string) => void;
  onInlineEdit: (uid: string, propKey: "label" | "headline" | "title", value: string) => void;
  onQuickSketchAdd: (screen: Screen, kind: QuickSketchKind) => void;
  onFixDeadEnd: (screen: Screen) => void;
  onRemoveAnnotation: (id: string) => void;
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [hoveredUid, setHoveredUid] = useState<string | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [wires, setWires] = useState<MeasuredWire[]>([]);
  const [svgBounds, setSvgBounds] = useState({ width: 920, height: 480 });

  const edgesRecord = useMemo(() => Object.fromEntries(edges.map((e) => [e.edgeId, e])), [edges]);
  const screensRecord = useMemo(
    () => Object.fromEntries(screens.map((s) => [s.screenId, s])),
    [screens],
  );
  const orderedScreens = useMemo(
    () => orderScreensByFlow(screens, edges, entryScreenId),
    [screens, edges, entryScreenId],
  );

  const measureWires = useCallback(() => {
    const container = boardRef.current;
    if (!container) return;
    const baseRect = container.getBoundingClientRect();
    const scale = zoom || 1;
    const toLocal = (rect: DOMRect) => ({
      left: (rect.left - baseRect.left) / scale,
      right: (rect.right - baseRect.left) / scale,
      top: (rect.top - baseRect.top) / scale,
      bottom: (rect.bottom - baseRect.top) / scale,
      cx: ((rect.left + rect.right) / 2 - baseRect.left) / scale,
      cy: ((rect.top + rect.bottom) / 2 - baseRect.top) / scale,
    });

    const screenRects = new Map<string, ReturnType<typeof toLocal>>();
    let maxCardBottom = 320;
    for (const scr of orderedScreens) {
      const el = container.querySelector(`[data-wf-screen="${scr.screenId}"]`);
      if (el) {
        const r = toLocal(el.getBoundingClientRect());
        screenRects.set(scr.screenId, r);
        if (r.bottom > maxCardBottom) maxCardBottom = r.bottom;
      }
    }

    const orderIndex = new Map(orderedScreens.map((s, idx) => [s.screenId, idx]));
    const nextWires: MeasuredWire[] = [];
    let returnLane = 0;

    for (const edge of edges) {
      const toRect = screenRects.get(edge.toScreenId);
      const fromScreenRect = screenRects.get(edge.fromScreenId);
      if (!toRect || !fromScreenRect) continue;

      const triggerEl =
        container.querySelector(`[data-wf-port="${edge.triggerUid}"]`) ??
        container.querySelector(`[data-wf-node="${edge.triggerUid}"]`);
      const startRect = triggerEl ? toLocal(triggerEl.getBoundingClientRect()) : fromScreenRect;
      const fromIdx = orderIndex.get(edge.fromScreenId) ?? 0;
      const toIdx = orderIndex.get(edge.toScreenId) ?? 0;
      const isForward = fromIdx < toIdx && edge.kind !== "return_flow";
      const triggerNode = nodes[edge.triggerUid];
      const pillLabel = triggerNode ? `${getNodeFriendlyLabel(triggerNode)} →` : edge.edgeId;

      if (isForward) {
        const x1 = triggerEl ? startRect.right : fromScreenRect.right;
        const y1 = triggerEl ? startRect.cy : fromScreenRect.top + 80;
        const x2 = toRect.left - 3;
        const y2 = toRect.top + 68;
        const dx = Math.max(36, (x2 - x1) * 0.45);
        const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        nextWires.push({
          id: edge.edgeId,
          triggerUid: edge.triggerUid,
          kind: "edge",
          edgeKind: edge.kind,
          label: pillLabel,
          d,
          x1,
          y1,
          labelX: (x1 + x2) / 2,
          labelY: (y1 + y2) / 2,
        });
      } else {
        const laneY = maxCardBottom + 28 + returnLane * 24;
        returnLane += 1;
        const x1 = triggerEl ? startRect.cx : (fromScreenRect.left + fromScreenRect.right) / 2;
        const y1 = triggerEl ? startRect.bottom : fromScreenRect.bottom;
        const x2 = (toRect.left + toRect.right) / 2;
        const y2 = toRect.bottom + 4;
        const d = `M ${x1} ${y1} C ${x1} ${laneY}, ${x2} ${laneY}, ${x2} ${y2}`;
        nextWires.push({
          id: edge.edgeId,
          triggerUid: edge.triggerUid,
          kind: "edge",
          edgeKind: edge.kind,
          label: pillLabel,
          d,
          x1,
          y1,
          labelX: (x1 + x2) / 2,
          labelY: laneY - 6,
        });
      }
    }

    for (const node of Object.values(nodes)) {
      if (node.actionBinding?.type === "ui_state") {
        const targetUid = node.actionBinding.targetUid;
        const sourceEl =
          container.querySelector(`[data-wf-port="${node.uid}"]`) ??
          container.querySelector(`[data-wf-node="${node.uid}"]`);
        const targetEl = container.querySelector(`[data-wf-node="${targetUid}"]`);
        if (!sourceEl || !targetEl) continue;
        const sRect = toLocal(sourceEl.getBoundingClientRect());
        const tRect = toLocal(targetEl.getBoundingClientRect());
        const x1 = sRect.right;
        const y1 = sRect.cy;
        const x2 = (tRect.left + tRect.right) / 2;
        const y2 = tRect.top - 3;
        const ctrlX = Math.max(x1 + 46, x2);
        const d = `M ${x1} ${y1} C ${ctrlX} ${y1}, ${x2} ${y2 - 34}, ${x2} ${y2}`;
        nextWires.push({
          id: `ui_${node.uid}_${targetUid}`,
          triggerUid: node.uid,
          kind: "ui_state",
          label: `◫ ${getNodeFriendlyLabel(nodes[targetUid] ?? node)}`,
          d,
          x1,
          y1,
          labelX: (x1 + x2) / 2 + 18,
          labelY: (y1 + y2) / 2,
        });
      }
    }

    setWires(nextWires);
    setSvgBounds({
      width: Math.max(container.scrollWidth / scale, 880),
      height: Math.max(container.scrollHeight / scale, maxCardBottom + returnLane * 24 + 70),
    });
  }, [orderedScreens, edges, nodes, zoom]);

  useLayoutEffect(() => {
    measureWires();
    const timer = setTimeout(measureWires, 60);
    const el = boardRef.current;
    const ro =
      typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(measureWires) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener("resize", measureWires);
    return () => {
      clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener("resize", measureWires);
    };
  }, [measureWires]);

  const activeVariantId = activeVariant.$extensions["dev.strata"].variantId;

  return (
    <div className="flex-1 overflow-auto p-6">
      <div
        ref={boardRef}
        style={{ zoom }}
        className="relative inline-flex min-w-full items-start gap-12 pb-16 pr-10"
      >
        {/* 버튼 ↔ 화면 / 서랍 유기적 베지어 SVG 레이어 */}
        <svg
          width={svgBounds.width}
          height={svgBounds.height}
          className="pointer-events-none absolute inset-0 z-10 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="wf-arrow-blue"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0d99ff" />
            </marker>
            <marker
              id="wf-arrow-green"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#14ae5c" />
            </marker>
            <marker
              id="wf-arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#71717a" />
            </marker>
          </defs>

          {wires.map((wire) => {
            const isHighlighted =
              hoveredWireId === wire.id ||
              selectedEdgeId === wire.id ||
              hoveredUid === wire.triggerUid ||
              selectedNodeUid === wire.triggerUid;
            const isUiState = wire.kind === "ui_state";
            const isReturn = wire.edgeKind === "return_flow";
            const strokeColor = isUiState ? "#14ae5c" : isReturn ? "#71717a" : "#0d99ff";
            const markerId = isUiState
              ? "url(#wf-arrow-green)"
              : isReturn
                ? "url(#wf-arrow-muted)"
                : "url(#wf-arrow-blue)";

            return (
              <g key={wire.id} className={isHighlighted ? "opacity-100" : "opacity-80"}>
                <path
                  d={wire.d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isHighlighted ? 2.6 : 1.7}
                  strokeDasharray={isUiState || isReturn ? "4 3" : undefined}
                  markerEnd={markerId}
                />
                <circle
                  cx={wire.x1}
                  cy={wire.y1}
                  r={isHighlighted ? 4 : 3}
                  fill="#18181b"
                  stroke={strokeColor}
                  strokeWidth="1.6"
                />
              </g>
            );
          })}
        </svg>

        {/* 클릭 가능한 연결 라벨 배지 */}
        {wires
          .filter((w) => w.kind === "edge")
          .map((wire) => {
            const isHighlighted =
              hoveredWireId === wire.id ||
              selectedEdgeId === wire.id ||
              hoveredUid === wire.triggerUid ||
              selectedNodeUid === wire.triggerUid;
            return (
              <button
                key={`pill-${wire.id}`}
                type="button"
                data-testid={`edge-${wire.id}`}
                onMouseEnter={() => {
                  setHoveredWireId(wire.id);
                  setHoveredUid(wire.triggerUid);
                }}
                onMouseLeave={() => {
                  setHoveredWireId(null);
                  setHoveredUid(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEdge(wire.id);
                }}
                style={{
                  left: wire.labelX,
                  top: wire.labelY,
                  transform: "translate(-50%, -50%)",
                }}
                className={`absolute z-20 rounded-[4px] border px-1.5 py-0.5 text-[9px] font-semibold transition whitespace-nowrap ${
                  isHighlighted
                    ? "border-[#0d99ff] bg-[#0d99ff] text-white"
                    : wire.edgeKind === "return_flow"
                      ? "border-[#3f3f46] bg-[#18181b] text-neutral-400 hover:text-white"
                      : "border-[#0d99ff]/50 bg-[#18181b] text-[#7cc4ff] hover:border-[#0d99ff] hover:text-white"
                }`}
              >
                {wire.label}
              </button>
            );
          })}

        {orderedScreens.map((screen, index) => {
          const isActive = screen.screenId === activeScreenId;
          const isEntry = screen.screenId === entryScreenId;
          const isTerminal = graphNodes[screen.screenId]?.terminal ?? false;
          const isGlobalNav = globalNavScreenIds.includes(screen.screenId);
          const screenNotes = annotations.filter(
            (n) => n.targetType === "screen" && n.targetId === screen.screenId,
          );
          const screenUids = collectScreenNodeSet(screen.rootNodeUid, nodes);
          const nodeNotesCount = annotations.filter(
            (n) => n.targetType === "node" && screenUids.has(n.targetId),
          ).length;
          const totalNotes = screenNotes.length + nodeNotesCount;
          const guard = analyzeScreenGuard(screen, nodes, diagnostics);
          const isWireTargetReady = Boolean(wiringFromUid);
          const isThemedFrame = isActive && selectedScreenThemed;
          const detachedOverlays = (nodes[screen.rootNodeUid]?.children ?? [])
            .map((uid) => nodes[uid])
            .filter((n): n is StructureNode =>
              Boolean(n && (n.role === "overlay.drawer" || n.role === "overlay.modal")),
            );

          return (
            <div key={screen.screenId} className="w-[286px] shrink-0 space-y-2">
              {/* 피그마 프레임 상단 캡션 */}
              <div className="flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={() => {
                    if (isWireTargetReady) {
                      onCompleteWireToScreen(screen.screenId);
                    } else {
                      onSelectScreen(screen.screenId, screen.rootNodeUid);
                    }
                  }}
                  className="flex items-center gap-1.5 text-left min-w-0"
                >
                  <span className="font-mono text-[10px] text-neutral-500">{index + 1}.</span>
                  <span
                    className={`truncate text-[12px] font-semibold ${
                      isActive ? "text-[#0d99ff]" : "text-neutral-200"
                    }`}
                  >
                    {screen.name}
                  </span>
                  <span className="font-mono text-[10px] text-neutral-500 truncate">
                    {screen.route}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {isThemedFrame && (
                    <span className="rounded-[3px] bg-[#0d99ff]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#7cc4ff]">
                      {activeVariant.$extensions["dev.strata"].variantName}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenNote(screen.screenId)}
                    className={`inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[10px] transition ${
                      totalNotes > 0
                        ? "border-[#f59e0b]/45 bg-[#fffbeb]/10 text-[#fbbf24]"
                        : "border-[#343438] bg-[#242427] text-neutral-400 hover:border-[#0d99ff] hover:text-white"
                    }`}
                  >
                    <StickyNote className="h-2.5 w-2.5" />
                    <span>{totalNotes > 0 ? totalNotes : "메모"}</span>
                  </button>
                </div>
              </div>

              {/* 아트보드 프레임 */}
              <div
                data-wf-screen={screen.screenId}
                onClick={() => {
                  if (isWireTargetReady) {
                    onCompleteWireToScreen(screen.screenId);
                  } else {
                    onSelectScreen(screen.screenId, screen.rootNodeUid);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    if (isWireTargetReady) {
                      onCompleteWireToScreen(screen.screenId);
                    } else {
                      onSelectScreen(screen.screenId, screen.rootNodeUid);
                    }
                  }
                }}
                className={`relative rounded-[8px] border bg-[#1b1b1e] p-2 transition cursor-pointer ${
                  isWireTargetReady
                    ? "border-[#0d99ff] ring-2 ring-[#0d99ff]/40 hover:ring-[#0d99ff]"
                    : isActive
                      ? "border-[#0d99ff] ring-1 ring-[#0d99ff]/40"
                      : guard.diagnostics.length > 0
                        ? "border-[#f24822]/75"
                        : "border-[#343438] hover:border-neutral-500"
                }`}
              >
                {isWireTargetReady && (
                  <div className="mb-1.5 rounded-[4px] bg-[#0d99ff] px-2 py-1 text-center text-[10px] font-semibold text-white">
                    클릭해 ‘{screen.name}’ 화면으로 연결
                  </div>
                )}

                <WireframePreview
                  screen={screen}
                  nodes={nodes}
                  screens={screensRecord}
                  edges={edgesRecord}
                  annotations={annotations}
                  variant={activeVariant}
                  themed={isThemedFrame}
                  previewState={isActive ? previewState : "default"}
                  selectedUid={selectedNodeUid}
                  hoveredUid={hoveredUid}
                  wiringFromUid={wiringFromUid}
                  onSelectNode={(uid) => onSelectNode(screen.screenId, uid)}
                  onHoverNode={setHoveredUid}
                  onInlineEdit={onInlineEdit}
                  onStartWire={onStartWire}
                />

                {/* 선택 화면 하단 즉시 스케치 바 (+ 버튼 / + 카드 / + 입력 / + 배너 / + 서랍) */}
                {isActive && !isWireTargetReady && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="mt-2 flex flex-wrap items-center gap-1 border-t border-[#2c2c30] pt-2"
                  >
                    {SKETCH_BUTTONS.map((sk) => (
                      <button
                        key={sk.kind}
                        type="button"
                        onClick={() => onQuickSketchAdd(screen, sk.kind)}
                        className="rounded-[3px] border border-[#383838] bg-[#242427] px-1.5 py-0.5 text-[9px] font-medium text-neutral-300 hover:border-[#0d99ff] hover:text-white transition"
                      >
                        {sk.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* 프레임 하단 상태 & AI 누락 즉시 수정 바 */}
                {(isEntry ||
                  isTerminal ||
                  (showGlobalNav && isGlobalNav) ||
                  guard.isDeadEnd ||
                  guard.unboundButtonUids.length > 0) && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 px-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {isEntry && (
                        <span className="rounded-[3px] bg-[#14ae5c]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#14ae5c]">
                          시작 화면
                        </span>
                      )}
                      {isTerminal && (
                        <span className="rounded-[3px] bg-[#343438] px-1.5 py-0.5 text-[9px] text-neutral-300">
                          완료 화면
                        </span>
                      )}
                      {showGlobalNav && isGlobalNav && (
                        <span className="rounded-[3px] bg-[#0d99ff]/15 px-1.5 py-0.5 text-[9px] text-[#7cc4ff]">
                          상단 메뉴
                        </span>
                      )}
                    </div>

                    {guard.isDeadEnd && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFixDeadEnd(screen);
                        }}
                        className="rounded-[3px] bg-[#f24822] px-1.5 py-0.5 text-[9px] font-semibold text-white hover:bg-[#dc3c18]"
                      >
                        출구 없음 · + 뒤로 버튼
                      </button>
                    )}
                    {!guard.isDeadEnd && guard.unboundButtonUids.length > 0 && (
                      <span className="rounded-[3px] bg-[#f24822]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#fca5a5]">
                        미연결 {guard.unboundButtonUids.length}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* 화면 밖으로 분리된 팝업·서랍 오버레이 서브 프레임 */}
              {detachedOverlays.length > 0 && (
                <div className="space-y-2 pt-3 pl-5">
                  <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#34d399]">
                    <span className="h-1.5 w-1.5 rounded-[1px] bg-[#14ae5c]" />
                    <span>분리된 팝업 · 서랍 ({detachedOverlays.length})</span>
                  </div>
                  {detachedOverlays.map((ov) => (
                    <OverlayDetachedFrame
                      key={ov.uid}
                      overlay={ov}
                      nodes={nodes}
                      annotations={annotations}
                      variant={activeVariant}
                      themed={isThemedFrame}
                      selectedUid={selectedNodeUid}
                      hoveredUid={hoveredUid}
                      onSelectNode={(uid) => onSelectNode(screen.screenId, uid)}
                      onHoverNode={setHoveredUid}
                      onInlineEdit={onInlineEdit}
                      onStartWire={onStartWire}
                    />
                  ))}
                </div>
              )}

              {/* 해당 화면의 설명·메모 카드 */}
              {annotations
                .filter(
                  (n) =>
                    (n.targetType === "screen" && n.targetId === screen.screenId) ||
                    (n.targetType === "node" && screenUids.has(n.targetId)),
                )
                .map((note) => {
                  const meta = ANNOTATION_META[note.category];
                  const targetNode = note.targetType === "node" ? nodes[note.targetId] : undefined;
                  return (
                    <div
                      key={note.id}
                      className={`group rounded-[5px] border px-2.5 py-2 text-[11px] space-y-1 ${meta.border}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`rounded-[3px] px-1.5 py-0.2 text-[9px] font-semibold ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                          <span className="truncate text-[10px] text-neutral-400">
                            {targetNode ? getNodeFriendlyLabel(targetNode) : "화면 전체"}
                          </span>
                        </div>
                        <button
                          type="button"
                          title="삭제"
                          onClick={() => onRemoveAnnotation(note.id)}
                          className="opacity-0 group-hover:opacity-100 rounded-[3px] p-0.5 text-neutral-400 hover:text-[#f24822]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="text-neutral-100 leading-snug">{note.body}</div>
                    </div>
                  );
                })}
            </div>
          );
        })}

        {/* 현재 선택한 테마 id 참조 유지용 (필요 시 확장) */}
        <span className="sr-only">{activeVariantId}</span>
      </div>
    </div>
  );
}

export function CenterCanvas() {
  const {
    workspace,
    resolved,
    diagnostics,
    activeTab,
    previewState,
    selectedNodeUid,
    setSelectedNodeUid,
    selectedEdgeId,
    setSelectedEdgeId,
    selectedScreenThemed,
    setSelectedScreenThemed,
    wiringFromUid,
    setWiringFromUid,
    canvasZoom,
    setCanvasZoom,
    showGlobalNav,
    setShowGlobalNav,
    setRightPanelMode,
    bindNodeAction,
    mutate,
  } = useStudioStore();

  const [addingScreen, setAddingScreen] = useState(false);
  const [newScreenTitle, setNewScreenTitle] = useState("");
  const [newScreenRoute, setNewScreenRoute] = useState("");
  const [insertEdgeName, setInsertEdgeName] = useState("VerifyScreen");
  const [insertEdgeRoute, setInsertEdgeRoute] = useState("/verify");

  if (!workspace || !resolved) {
    return (
      <main className="strata-canvas flex flex-1 items-center justify-center text-xs text-neutral-500">
        작업 공간을 불러오는 중...
      </main>
    );
  }

  if (activeTab === "Export") {
    return (
      <>
        <CodeExportView />
        <BriefSketchModal />
      </>
    );
  }

  const activeVariantId = workspace.project.activeVariantId;
  const activeVariant = resolved.resolvedVariant;
  const screensList = Object.values(resolved.resolvedStructure.screens);
  const edgesList = Object.values(resolved.resolvedFlow.edges);
  const nodesMap = resolved.resolvedStructure.nodes;
  const allAnnotations = workspace.overrides.annotations ?? [];
  const selectedEdge = selectedEdgeId ? resolved.resolvedFlow.edges[selectedEdgeId] : undefined;
  const wiringFromNode = wiringFromUid ? nodesMap[wiringFromUid] : undefined;

  const handleInlineEdit = (
    uid: string,
    propKey: "label" | "headline" | "title",
    value: string,
  ) => {
    void mutate({
      action: "patch",
      actor: "user",
      stage: "stage1_structure",
      layer: "structure",
      patches: [{ op: "replace", path: `/nodes/${uid}/props/${propKey}`, value }],
    });
  };

  const handleQuickSketchAdd = (screen: Screen, kind: QuickSketchKind) => {
    const rootNode = nodesMap[screen.rootNodeUid];
    if (!rootNode) return;
    const newNode = buildQuickNode(kind);
    void mutate({
      action: "patch",
      actor: "user",
      stage: "stage1_structure",
      layer: "structure",
      patches: [
        { op: "add", path: `/nodes/${newNode.uid}`, value: newNode },
        {
          op: "replace",
          path: `/nodes/${rootNode.uid}/children`,
          value: [...rootNode.children, newNode.uid],
        },
      ],
    });
    setSelectedNodeUid(newNode.uid);
    setRightPanelMode("inspector");
  };

  const handleFixDeadEnd = (screen: Screen) => {
    const rootNode = nodesMap[screen.rootNodeUid];
    if (!rootNode) return;
    const uid = `node_back_${Date.now().toString(36).slice(-4)}`;
    const backBtn: StructureNode = {
      uid,
      semanticName: `BackBtn_${uid.slice(-4)}`,
      role: "action.ghost",
      layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
      children: [],
      supportedStates: ["default"],
      props: { label: "이전 화면으로" },
      actionBinding: { type: "system_utility", utility: "history_back" },
    };
    void mutate({
      action: "patch",
      actor: "user",
      stage: "stage1_structure",
      layer: "structure",
      patches: [
        { op: "add", path: `/nodes/${uid}`, value: backBtn },
        {
          op: "replace",
          path: `/nodes/${rootNode.uid}/children`,
          value: [...rootNode.children, uid],
        },
      ],
    });
  };

  const handleCompleteWireToScreen = async (targetScreenId: string) => {
    if (!wiringFromUid) return;
    const sourceScreen = screensList.find((s) =>
      collectScreenNodeSet(s.rootNodeUid, nodesMap).has(wiringFromUid),
    );
    if (!sourceScreen) {
      setWiringFromUid(null);
      return;
    }
    const edgeId =
      `edge_${sourceScreen.screenId}_to_${targetScreenId}_${wiringFromUid.slice(-4)}`.replace(
        /[^a-zA-Z0-9_]/g,
        "_",
      );
    await mutate({
      action: "connect-edge",
      actor: "user",
      edge: {
        edgeId,
        fromScreenId: sourceScreen.screenId,
        toScreenId: targetScreenId,
        triggerUid: wiringFromUid,
        triggerEvent: "onClick",
        kind: "primary_flow",
        payloadContract: [],
      } satisfies FlowEdge,
    });
    await bindNodeAction(wiringFromUid, { type: "navigate", edgeId });
    setWiringFromUid(null);
  };

  const handleCreateScreenAndWire = async () => {
    if (!wiringFromUid || !wiringFromNode) return;
    const res = (await mutate({
      action: "add-screen",
      title: `${getNodeFriendlyLabel(wiringFromNode)} 화면`,
    })) as { screenId?: string } | undefined;
    if (res?.screenId) {
      await handleCompleteWireToScreen(res.screenId);
    } else {
      setWiringFromUid(null);
    }
  };

  return (
    <main className="strata-canvas flex flex-1 flex-col overflow-hidden">
      {/* 통합 캔버스 상단 컨트롤 스트립 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343438] bg-[#242427]/95 px-4 py-1.5 text-[11px]">
        <div className="flex items-center gap-2">
          <Hash className="h-3.5 w-3.5 text-[#0d99ff]" />
          <span className="font-semibold text-neutral-100">
            멀티페이지 흐름 보드 ({screensList.length}개)
          </span>

          <button
            type="button"
            data-testid="canvas-add-screen-btn"
            onClick={() => setAddingScreen(!addingScreen)}
            className="inline-flex items-center gap-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-0.5 text-[10px] font-medium text-neutral-200 hover:border-[#0d99ff] hover:text-white"
          >
            <Plus className="h-3 w-3 text-[#0d99ff]" />
            <span>새 화면</span>
          </button>

          <button
            type="button"
            onClick={() => setRightPanelMode("guard")}
            className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-semibold transition ${
              diagnostics.length > 0
                ? "border-[#f24822]/50 bg-[#f24822]/15 text-[#fca5a5] hover:bg-[#f24822]/25"
                : "border-[#14ae5c]/45 bg-[#14ae5c]/15 text-[#34d399]"
            }`}
          >
            {diagnostics.length > 0 ? (
              <>
                <AlertTriangle className="h-3 w-3" />
                <span>누락 {diagnostics.length}건 감지</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" />
                <span>기능 누락 0건</span>
              </>
            )}
          </button>
        </div>

        {/* 우측: 빠른 테마 프리셋 칩 + 선택 화면 모드 + 줌 */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-[5px] border border-[#343438] bg-[#1b1b1d] p-0.5">
            {workspace.project.variantIds.map((vid) => {
              const v = workspace.variants[vid];
              const vt = extractThemeTokens(v);
              const active = vid === activeVariantId;
              return (
                <button
                  key={vid}
                  type="button"
                  data-testid={`quick-theme-${vid}`}
                  onClick={() => void mutate({ action: "set-active-variant", variantId: vid })}
                  className={`inline-flex items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[10px] transition ${
                    active
                      ? "bg-[#343438] text-white font-semibold"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <span
                    style={{ backgroundColor: vt.brandPrimary }}
                    className="h-2 w-2 rounded-[2px]"
                  />
                  <span>{v?.$extensions["dev.strata"].variantName ?? vid}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setRightPanelMode("theme")}
              title="색상/둥글기/서체 자세히 조절"
              className="inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[10px] text-[#7cc4ff] hover:bg-[#343438]"
            >
              <Palette className="h-3 w-3" />
            </button>
          </div>

          <div className="flex items-center rounded-[5px] border border-[#343438] bg-[#1b1b1d] p-0.5 text-[10px]">
            <button
              type="button"
              data-testid="mode-selected-themed"
              onClick={() => setSelectedScreenThemed(true)}
              className={`rounded-[3px] px-2 py-0.5 transition ${
                selectedScreenThemed ? "bg-[#0d99ff] text-white font-semibold" : "text-neutral-400"
              }`}
            >
              선택 화면 테마적용
            </button>
            <button
              type="button"
              data-testid="mode-selected-wireframe"
              onClick={() => setSelectedScreenThemed(false)}
              className={`rounded-[3px] px-2 py-0.5 transition ${
                !selectedScreenThemed ? "bg-[#343438] text-white font-semibold" : "text-neutral-400"
              }`}
            >
              전체 와이어프레임
            </button>
          </div>

          <div className="flex items-center rounded-[4px] border border-[#343438] bg-[#1b1b1d] p-0.5 text-[10px]">
            {([0.85, 1] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setCanvasZoom(z)}
                className={`rounded-[3px] px-1.5 py-0.5 font-mono ${
                  canvasZoom === z ? "bg-[#343438] text-white" : "text-neutral-400"
                }`}
              >
                {Math.round(z * 100)}%
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGlobalNav(!showGlobalNav)}
            className={`rounded-[4px] border px-2 py-0.5 text-[10px] transition ${
              showGlobalNav
                ? "border-[#0d99ff] bg-[#0d99ff]/15 text-white"
                : "border-[#383838] bg-[#1e1e1e] text-neutral-400 hover:text-white"
            }`}
          >
            공통 메뉴 ({resolved.resolvedFlow.globalNavScreenIds.length})
          </button>
        </div>
      </div>

      {/* 새 화면 빠른 스케치 바 */}
      {addingScreen && (
        <form
          className="flex flex-wrap items-center gap-2 border-b border-[#343438] bg-[#1e1e1e] px-4 py-2 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newScreenTitle.trim()) return;
            void mutate({
              action: "add-screen",
              title: newScreenTitle.trim(),
              route: newScreenRoute.trim() || undefined,
            });
            setNewScreenTitle("");
            setNewScreenRoute("");
            setAddingScreen(false);
          }}
        >
          <span className="font-semibold text-neutral-200">새 화면 추가:</span>
          <input
            value={newScreenTitle}
            onChange={(e) => setNewScreenTitle(e.target.value)}
            placeholder="화면 제목 (예: 주문 완료)"
            className="w-44 rounded-[4px] border border-[#383838] bg-[#242427] px-2.5 py-1 text-white outline-none focus:border-[#0d99ff]"
          />
          <input
            value={newScreenRoute}
            onChange={(e) => setNewScreenRoute(e.target.value)}
            placeholder="경로 (예: /orders/complete)"
            className="w-40 rounded-[4px] border border-[#383838] bg-[#242427] px-2.5 py-1 font-mono text-white outline-none focus:border-[#0d99ff]"
          />
          <button
            type="submit"
            className="rounded-[4px] bg-[#0d99ff] px-3 py-1 font-semibold text-white hover:bg-[#0c8ce9]"
          >
            바로 생성
          </button>
          <button
            type="button"
            onClick={() => setAddingScreen(false)}
            className="rounded-[4px] px-2 py-1 text-neutral-400 hover:text-white"
          >
            닫기
          </button>
        </form>
      )}

      {/* 클릭-연결(Wiring) 가이드 바 */}
      {wiringFromNode && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d99ff]/60 bg-[#0d99ff]/15 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 text-white">
            <Link2 className="h-3.5 w-3.5 text-[#0d99ff]" />
            <span>
              <strong>‘{getNodeFriendlyLabel(wiringFromNode)}’</strong> 버튼을 눌렀을 때 이동할{" "}
              <strong className="text-[#7cc4ff]">대상 화면을 아래 보드에서 클릭</strong>하세요.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCreateScreenAndWire()}
              className="rounded-[4px] bg-[#14ae5c] px-2.5 py-1 text-[11px] font-semibold text-neutral-950 hover:bg-[#16c267]"
            >
              + 새 화면 만들어 연결
            </button>
            <button
              type="button"
              onClick={() => {
                void bindNodeAction(wiringFromNode.uid, {
                  type: "system_utility",
                  utility: "history_back",
                });
                setWiringFromUid(null);
              }}
              className="rounded-[4px] border border-[#383838] bg-[#242427] px-2.5 py-1 text-[11px] text-neutral-200 hover:border-[#0d99ff]"
            >
              ↶ 뒤로 가기
            </button>
            <button
              type="button"
              onClick={() => setWiringFromUid(null)}
              className="rounded-[4px] p-1 text-neutral-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 엣지 라벨 클릭 시 두 화면 사이에 새 화면 끼워넣기 바 */}
      {selectedEdge && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const slug = insertEdgeName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "mid";
            const idSuffix = Date.now().toString().slice(-4);
            const cleanRoute = insertEdgeRoute.startsWith("/")
              ? insertEdgeRoute
              : `/${insertEdgeRoute}`;
            void mutate({
              action: "insert-screen-between",
              actor: "user",
              edgeId: selectedEdge.edgeId,
              mode: "linear_gate",
              newScreen: {
                screenId: `screen_${slug}_${idSuffix}`,
                name: insertEdgeName || "VerifyScreen",
                route: cleanRoute,
                rootNodeUid: `node_${slug}_root_${idSuffix}`,
                primaryActionUid: `node_${slug}_cta_${idSuffix}`,
                primaryActionLabel: "다음 단계 진행",
                backActionUid: `node_${slug}_back_${idSuffix}`,
              },
              rationale: "Inserted intermediate screen from Studio canvas",
            });
            setSelectedEdgeId(null);
          }}
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#383838] bg-[#1e1e1e] px-4 py-2 text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-3.5 w-3.5 text-[#0d99ff]" />
            <span className="text-neutral-200">
              연결선 <strong className="font-mono text-[#7cc4ff]">{selectedEdge.edgeId}</strong>{" "}
              사이에 중간 화면 끼워 넣기:
            </span>
            <input
              value={insertEdgeName}
              onChange={(e) => setInsertEdgeName(e.target.value)}
              placeholder="새 화면 이름"
              className="w-32 rounded-[4px] border border-[#383838] bg-[#242427] px-2 py-1 text-[11px] text-white outline-none focus:border-[#0d99ff]"
            />
            <input
              value={insertEdgeRoute}
              onChange={(e) => setInsertEdgeRoute(e.target.value)}
              placeholder="/verify"
              className="w-24 rounded-[4px] border border-[#383838] bg-[#242427] px-2 py-1 font-mono text-[11px] text-white outline-none focus:border-[#0d99ff]"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              data-testid="insert-screen-submit"
              className="rounded-[4px] bg-[#0d99ff] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0c8ce9]"
            >
              화면 끼워 넣기
            </button>
            <button
              type="button"
              onClick={() => setSelectedEdgeId(null)}
              className="rounded-[4px] px-2 py-1 text-[11px] text-neutral-400 hover:text-white"
            >
              닫기
            </button>
          </div>
        </form>
      )}

      {/* 메인 피그마 멀티페이지 연결 보드 */}
      <PrototypeWireframeBoard
        screens={screensList}
        nodes={nodesMap}
        edges={edgesList}
        graphNodes={resolved.resolvedFlow.graphNodes}
        entryScreenId={resolved.resolvedFlow.entryScreenId}
        globalNavScreenIds={resolved.resolvedFlow.globalNavScreenIds}
        activeScreenId={workspace.project.activeScreenId}
        activeVariant={activeVariant}
        previewState={previewState}
        selectedNodeUid={selectedNodeUid}
        selectedEdgeId={selectedEdgeId}
        selectedScreenThemed={selectedScreenThemed}
        wiringFromUid={wiringFromUid}
        annotations={allAnnotations}
        diagnostics={diagnostics}
        showGlobalNav={showGlobalNav}
        zoom={canvasZoom}
        onSelectScreen={(screenId, rootUid) => {
          void mutate({ action: "set-active-screen", screenId });
          setSelectedNodeUid(rootUid);
          setSelectedEdgeId(null);
          setRightPanelMode("inspector");
        }}
        onSelectNode={(screenId, uid) => {
          void mutate({ action: "set-active-screen", screenId });
          setSelectedNodeUid(uid);
          setSelectedEdgeId(null);
          setRightPanelMode("inspector");
        }}
        onOpenNote={(screenId) => {
          void mutate({ action: "set-active-screen", screenId });
          setSelectedNodeUid(null);
          setSelectedEdgeId(null);
          setRightPanelMode("inspector");
        }}
        onSelectEdge={(edgeId) => {
          setSelectedEdgeId(edgeId);
          const edge = resolved.resolvedFlow.edges[edgeId];
          if (edge) {
            void mutate({ action: "set-active-screen", screenId: edge.fromScreenId });
            setSelectedNodeUid(edge.triggerUid);
          }
        }}
        onStartWire={(uid) => {
          setSelectedNodeUid(uid);
          setWiringFromUid(wiringFromUid === uid ? null : uid);
        }}
        onCompleteWireToScreen={(targetScreenId) => void handleCompleteWireToScreen(targetScreenId)}
        onInlineEdit={handleInlineEdit}
        onQuickSketchAdd={handleQuickSketchAdd}
        onFixDeadEnd={handleFixDeadEnd}
        onRemoveAnnotation={(id) => void mutate({ action: "remove-annotation", id })}
      />

      <BriefSketchModal />
    </main>
  );
}
