import {
  type AnnotationNote,
  type DtcgVariantFile,
  type FlowEdge,
  INTERACTIVE_ROLES,
  type Screen,
  type StructureNode,
} from "@strata-ui/ir-schema";
import { AlertCircle, ChevronDown, Link2, StickyNote } from "lucide-react";
import { useEffect, useState } from "react";
import { getNodeFriendlyLabel } from "../ko-labels";
import { extractThemeTokens, getInlineEditableProp } from "../sketch-helpers";
import type { PreviewState } from "../store";

function getButtonLinkHint(
  node: StructureNode,
  edges: Record<string, FlowEdge>,
  screens: Record<string, Screen>,
  nodes: Record<string, StructureNode>,
): string | null {
  const b = node.actionBinding;
  if (!b || b.type === "unbound") return null;
  if (b.type === "navigate") {
    const edge = edges[b.edgeId];
    const target = edge ? screens[edge.toScreenId] : undefined;
    return target ? `→ ${target.name.replace(/Screen$/, "")}` : "→ 이동";
  }
  if (b.type === "ui_state") {
    const target = nodes[b.targetUid];
    return target ? `◫ ${getNodeFriendlyLabel(target)}` : "◫ 열기";
  }
  if (b.type === "domain_command") {
    if (b.onSuccess.kind === "navigate") {
      const edge = edges[b.onSuccess.edgeId];
      const target = edge ? screens[edge.toScreenId] : undefined;
      return target ? `→ ${target.name.replace(/Screen$/, "")}` : `실행: ${b.commandName}`;
    }
    return `실행: ${b.commandName}`;
  }
  if (b.type === "system_utility") {
    if (b.utility === "history_back") return "↶ 뒤로";
    if (b.utility === "dismiss_overlay") return "× 닫기";
    if (b.utility === "external_url") return "↗ 링크";
    return "복사";
  }
  return null;
}

export function WireframePreview({
  screen,
  nodes,
  screens = {},
  edges = {},
  annotations = [],
  variant,
  themed = false,
  previewState = "default",
  compact = false,
  selectedUid,
  hoveredUid,
  wiringFromUid,
  onSelectNode,
  onHoverNode,
  onInlineEdit,
  onStartWire,
}: {
  screen: Screen;
  nodes: Record<string, StructureNode>;
  screens?: Record<string, Screen>;
  edges?: Record<string, FlowEdge>;
  annotations?: AnnotationNote[];
  variant?: DtcgVariantFile;
  themed?: boolean;
  previewState?: PreviewState;
  compact?: boolean;
  selectedUid?: string | null;
  hoveredUid?: string | null;
  wiringFromUid?: string | null;
  onSelectNode?: (uid: string) => void;
  onHoverNode?: (uid: string | null) => void;
  onInlineEdit?: (uid: string, propKey: "label" | "headline" | "title", value: string) => void;
  onStartWire?: (uid: string) => void;
}) {
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  useEffect(() => {
    setEditingUid(null);
  }, []);

  const root = nodes[screen.rootNodeUid];
  const children = (root?.children ?? [])
    .map((uid) => nodes[uid])
    .filter((n): n is StructureNode => Boolean(n));

  const theme = extractThemeTokens(themed ? variant : undefined);

  const noteCountByNode = new Map<string, number>();
  for (const n of annotations) {
    if (n.targetType === "node") {
      noteCountByNode.set(n.targetId, (noteCountByNode.get(n.targetId) ?? 0) + 1);
    }
  }

  const overlays = children.filter(
    (c) => c.role === "overlay.drawer" || c.role === "overlay.modal",
  );
  const flowChildren = children.filter(
    (c) => c.role !== "overlay.drawer" && c.role !== "overlay.modal",
  );

  const beginInlineEdit = (node: StructureNode, e: React.MouseEvent) => {
    if (!onInlineEdit || compact) return;
    e.stopPropagation();
    const { current } = getInlineEditableProp(node);
    setEditingUid(node.uid);
    setEditDraft(current);
  };

  const commitInlineEdit = (node: StructureNode) => {
    if (!onInlineEdit || editingUid !== node.uid) return;
    const { propKey, current } = getInlineEditableProp(node);
    const trimmed = editDraft.trim();
    setEditingUid(null);
    if (trimmed && trimmed !== current) {
      onInlineEdit(node.uid, propKey, trimmed);
    }
  };

  const renderTextOrInlineInput = (node: StructureNode, display: string, className: string) => {
    if (editingUid === node.uid) {
      return (
        <input
          value={editDraft}
          onChange={(e) => setEditDraft(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onBlur={() => commitInlineEdit(node)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commitInlineEdit(node);
            } else if (e.key === "Escape") {
              setEditingUid(null);
            }
          }}
          className="w-full min-w-[60px] rounded-[3px] border border-[#0d99ff] bg-white px-1 py-0.2 text-[10px] font-medium text-zinc-900 outline-none"
        />
      );
    }
    return (
      <span
        onDoubleClick={(e) => beginInlineEdit(node, e)}
        title={onInlineEdit && !compact ? "더블클릭해서 바로 수정" : undefined}
        className={className}
      >
        {display}
      </span>
    );
  };

  const renderBlock = (node: StructureNode, depth = 0): React.ReactNode => {
    const isSelected = selectedUid === node.uid;
    const isHovered = hoveredUid === node.uid;
    const isInteractive = INTERACTIVE_ROLES.has(node.role);
    const isUnbound =
      isInteractive && (!node.actionBinding || node.actionBinding.type === "unbound");
    const isWiringSource = wiringFromUid === node.uid;
    const label = getNodeFriendlyLabel(node);
    const linkHint = isInteractive ? getButtonLinkHint(node, edges, screens, nodes) : null;
    const noteCount = noteCountByNode.get(node.uid) ?? 0;

    const handleClick = (e: React.MouseEvent) => {
      if (!onSelectNode) return;
      e.stopPropagation();
      onSelectNode(node.uid);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (!onSelectNode) return;
      if (e.key === "Enter" || e.key === " ") {
        e.stopPropagation();
        onSelectNode(node.uid);
      }
    };

    const noteBadge = noteCount > 0 && (
      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[3px] border border-[#f59e0b]/45 bg-[#fef9c3] px-1 py-0.2 text-[8px] font-semibold text-[#854d0e]">
        <StickyNote className="h-2 w-2" />
        {noteCount}
      </span>
    );

    const handles = isSelected && !compact && (
      <>
        <span className="pointer-events-none absolute -top-1 -left-1 z-10 h-1.5 w-1.5 border border-[#0d99ff] bg-white" />
        <span className="pointer-events-none absolute -top-1 -right-1 z-10 h-1.5 w-1.5 border border-[#0d99ff] bg-white" />
        <span className="pointer-events-none absolute -bottom-1 -left-1 z-10 h-1.5 w-1.5 border border-[#0d99ff] bg-white" />
        <span className="pointer-events-none absolute -bottom-1 -right-1 z-10 h-1.5 w-1.5 border border-[#0d99ff] bg-white" />
      </>
    );

    const surfaceStyle: React.CSSProperties | undefined = themed
      ? {
          backgroundColor: isSelected || isHovered ? "#eff8ff" : theme.surfaceBg,
          color: theme.textPrimary,
          borderRadius: theme.radiusMd,
          fontFamily: theme.fontFamily,
          borderColor:
            isSelected || isHovered ? "#0d99ff" : isUnbound ? theme.danger : "rgba(15,23,42,0.14)",
        }
      : undefined;

    const baseFrame = `relative border transition ${
      themed
        ? ""
        : `rounded-[5px] ${
            isSelected || isHovered
              ? "border-[#0d99ff] bg-[#eff8ff]"
              : isUnbound
                ? "border-rose-400 bg-rose-50"
                : "border-[#e4e4e7] bg-white"
          }`
    } ${onSelectNode ? "cursor-pointer hover:border-[#0d99ff]/70" : ""}`;

    // 1. 상단 네비게이션 바
    if (node.role === "navigation.top") {
      const subBtns = node.children
        .map((c) => nodes[c])
        .filter((n): n is StructureNode => Boolean(n));
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} flex items-center justify-between gap-2 px-2.5 ${
            compact ? "py-1" : "py-1.5"
          }`}
        >
          {handles}
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              style={themed ? { backgroundColor: theme.brandPrimary } : undefined}
              className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[#18181b]"
            />
            {renderTextOrInlineInput(node, label, "truncate text-[10px] font-semibold cursor-text")}
            {noteBadge}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {subBtns.map((btn) => {
              const subSel = selectedUid === btn.uid || hoveredUid === btn.uid;
              const subUnbound = !btn.actionBinding || btn.actionBinding.type === "unbound";
              return (
                <span
                  key={btn.uid}
                  data-wf-node={btn.uid}
                  onMouseEnter={() => onHoverNode?.(btn.uid)}
                  onMouseLeave={() => onHoverNode?.(null)}
                  onClick={(e) => {
                    if (!onSelectNode) return;
                    e.stopPropagation();
                    onSelectNode(btn.uid);
                  }}
                  onKeyDown={(e) => {
                    if (!onSelectNode) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      onSelectNode(btn.uid);
                    }
                  }}
                  style={
                    themed && !subSel && !subUnbound
                      ? {
                          backgroundColor: theme.subtleBg,
                          color: theme.brandPrimary,
                          borderRadius: theme.radiusMd,
                          borderColor: `${theme.brandPrimary}44`,
                        }
                      : undefined
                  }
                  className={`relative inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[9px] font-semibold transition ${
                    subSel
                      ? "border-[#0d99ff] bg-[#0d99ff] text-white"
                      : subUnbound
                        ? "border-rose-500 bg-rose-50 text-rose-700"
                        : "border-[#0d99ff]/50 bg-[#eff8ff] text-[#0369a1]"
                  }`}
                >
                  {renderTextOrInlineInput(btn, getNodeFriendlyLabel(btn), "truncate max-w-[78px]")}
                  <button
                    type="button"
                    data-wf-port={btn.uid}
                    title={subUnbound ? "클릭해 대상 화면 연결" : "연결선 재지정"}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartWire?.(btn.uid);
                    }}
                    className={`h-2 w-2 rounded-[2px] shrink-0 transition ${
                      subUnbound
                        ? "bg-rose-500 ring-2 ring-rose-300"
                        : "bg-[#0d99ff] hover:ring-2 hover:ring-[#0d99ff]/40"
                    }`}
                  />
                </span>
              );
            })}
          </div>
        </div>
      );
    }

    // 2. 탭 바
    if (node.role === "navigation.tabs") {
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} flex items-center gap-1 p-1`}
        >
          {handles}
          {["전체", "진행중", "완료"].map((tab, i) => (
            <span
              key={tab}
              style={
                themed && i === 0
                  ? {
                      backgroundColor: theme.brandPrimary,
                      color: "#ffffff",
                      borderRadius: theme.radiusMd,
                    }
                  : undefined
              }
              className={`rounded-[3px] px-2 py-0.5 text-[9px] ${
                i === 0 ? "bg-zinc-900 text-white font-medium" : "text-zinc-500"
              }`}
            >
              {tab}
            </span>
          ))}
        </div>
      );
    }

    // 3. 메인 히어로 배너
    if (node.role === "content.hero") {
      const sub = typeof node.props?.subheadline === "string" ? node.props.subheadline : undefined;
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} ${
            compact
              ? "px-2 py-1.5 space-y-1"
              : "grid grid-cols-12 items-center gap-2.5 px-2.5 py-2.5"
          }`}
        >
          {handles}
          <div className={compact ? "" : "col-span-8 space-y-1 min-w-0"}>
            <div className="flex items-center gap-1.5">
              {renderTextOrInlineInput(
                node,
                label,
                "truncate text-[11px] font-bold tracking-tight cursor-text",
              )}
              {noteBadge}
            </div>
            <div
              style={themed ? { color: theme.textMuted } : undefined}
              className="text-[9px] text-zinc-500 truncate"
            >
              {sub ?? "핵심 안내 문구 영역"}
            </div>
          </div>
          {!compact && (
            <div
              style={
                themed
                  ? { backgroundColor: theme.subtleBg, borderRadius: theme.radiusMd }
                  : undefined
              }
              className="col-span-4 h-10 rounded-[4px] bg-[#eef2f6] border border-[#e2e8f0]"
            />
          )}
        </div>
      );
    }

    // 4. 카드 격자 배치
    if (node.role === "layout.grid") {
      const cols = node.layout.type === "grid" ? node.layout.columns : 2;
      const gridClass = cols === 2 ? "grid-cols-2" : cols === 4 ? "grid-cols-4" : "grid-cols-3";
      const realChildren = node.children
        .map((c) => nodes[c])
        .filter((n): n is StructureNode => Boolean(n));
      const fillerCount = Math.max(0, cols - realChildren.length);
      const fillerKeys = Array.from({ length: fillerCount }, (_, i) => `filler-${i}`);

      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} p-2 space-y-1.5`}
        >
          {handles}
          {!compact && (
            <div className="flex items-center justify-between text-[9px] font-medium opacity-75">
              <span>
                {label} ({cols}열)
              </span>
              {noteBadge}
            </div>
          )}
          <div className={`grid ${gridClass} gap-1.5`}>
            {realChildren.map((child) => renderBlock(child, depth + 1))}
            {fillerKeys.map((fk) => (
              <div
                key={`${node.uid}-${fk}`}
                style={
                  themed
                    ? { backgroundColor: theme.subtleBg, borderRadius: theme.radiusMd }
                    : undefined
                }
                className="rounded-[4px] border border-dashed border-zinc-300 bg-zinc-50/80 p-1.5 space-y-1.5"
              >
                <div className={`${compact ? "h-3" : "h-6"} w-full rounded-[2px] bg-zinc-200/80`} />
                <div className="h-1.5 w-3/4 rounded-[1px] bg-zinc-300" />
                {!compact && <div className="h-1 w-1/2 rounded-[1px] bg-zinc-200" />}
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 5. 정보 카드
    if (node.role === "content.card") {
      const price = typeof node.props?.price === "string" ? node.props.price : undefined;
      const cardChildren = node.children
        .map((c) => nodes[c])
        .filter((n): n is StructureNode => Boolean(n));
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} p-1.5 space-y-1`}
        >
          {handles}
          {!compact && (
            <div
              style={
                themed
                  ? { backgroundColor: theme.subtleBg, borderRadius: theme.radiusMd }
                  : undefined
              }
              className="h-6 w-full rounded-[3px] bg-[#eef2f6]"
            />
          )}
          {previewState === "loading" && themed ? (
            <div className="space-y-1 py-0.5">
              <div className="h-2 w-4/5 rounded-[2px] bg-zinc-300" />
              <div className="h-1.5 w-1/2 rounded-[2px] bg-zinc-200" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-1">
                {renderTextOrInlineInput(
                  node,
                  label,
                  "truncate text-[9px] font-semibold cursor-text",
                )}
                {noteBadge}
              </div>
              {price && (
                <div
                  style={themed ? { color: theme.brandPrimary } : undefined}
                  className="font-mono text-[9px] font-medium text-[#0284c7]"
                >
                  {price}
                </div>
              )}
            </>
          )}
          {!compact && cardChildren.length > 0 && (
            <div className="space-y-1 pt-0.5">
              {cardChildren.map((ch) => renderBlock(ch, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    // 6. 목록 리스트
    if (node.role === "content.list") {
      const nested = node.children
        .map((c) => nodes[c])
        .filter((n): n is StructureNode => Boolean(n));
      const sampleRows = compact ? [1, 2] : [1, 2, 3];
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} p-2 space-y-1.5`}
        >
          {handles}
          <div className="flex items-center justify-between gap-1 text-[9px] font-semibold">
            {renderTextOrInlineInput(node, label, "truncate cursor-text")}
            {noteBadge}
          </div>
          {themed && previewState === "empty" ? (
            <div
              style={{ backgroundColor: theme.subtleBg, color: theme.textMuted }}
              className="rounded-[3px] border border-dashed border-zinc-300 px-2 py-2.5 text-center text-[9px]"
            >
              {node.stateCopy?.empty ?? "아직 등록된 항목이 없어요."}
            </div>
          ) : (
            <div className="space-y-1">
              {sampleRows.map((rowIdx) => (
                <div
                  key={`${node.uid}-row-${rowIdx}`}
                  style={themed ? { backgroundColor: theme.subtleBg } : undefined}
                  className="flex items-center justify-between gap-2 rounded-[3px] border border-zinc-200 bg-zinc-50 px-2 py-1"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-zinc-300" />
                    <div className="space-y-0.5 flex-1 min-w-0">
                      <div className="h-1.5 w-3/4 rounded-[1px] bg-zinc-400" />
                      {!compact && <div className="h-1 w-1/2 rounded-[1px] bg-zinc-200" />}
                    </div>
                  </div>
                  <span className="h-2 w-7 shrink-0 rounded-[2px] bg-zinc-300" />
                </div>
              ))}
            </div>
          )}
          {!compact && nested.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-zinc-200">
              {nested.map((ch) => renderBlock(ch, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    // 7. 상세 요약
    if (node.role === "content.detail") {
      const nested = node.children
        .map((c) => nodes[c])
        .filter((n): n is StructureNode => Boolean(n));
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} p-2 space-y-1.5`}
        >
          {handles}
          <div className="flex items-center justify-between gap-1 text-[10px] font-semibold">
            {renderTextOrInlineInput(node, label, "truncate cursor-text")}
            {noteBadge}
          </div>
          {!compact && (
            <div
              style={themed ? { backgroundColor: theme.subtleBg } : undefined}
              className="grid grid-cols-2 gap-1.5 rounded-[3px] border border-zinc-200 bg-zinc-50 p-1.5"
            >
              <div className="space-y-1">
                <div className="h-1 w-8 rounded-[1px] bg-zinc-300" />
                <div className="h-1.5 w-14 rounded-[1px] bg-zinc-500" />
              </div>
              <div className="space-y-1">
                <div className="h-1 w-8 rounded-[1px] bg-zinc-300" />
                <div className="h-1.5 w-12 rounded-[1px] bg-zinc-500" />
              </div>
            </div>
          )}
          {!compact && nested.length > 0 && (
            <div className="space-y-1 pt-0.5">{nested.map((ch) => renderBlock(ch, depth + 1))}</div>
          )}
        </div>
      );
    }

    // 8. 입력창 / 셀렉트 박스
    if (node.role === "input.text" || node.role === "input.select") {
      const ph =
        typeof node.props?.placeholder === "string"
          ? node.props.placeholder
          : Array.isArray(node.props?.options)
            ? String(node.props.options[0] ?? "항목 선택")
            : "입력 예시";
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={surfaceStyle}
          className={`${baseFrame} px-2.5 py-1.5 space-y-1`}
        >
          {handles}
          <div className="flex items-center justify-between gap-1">
            {renderTextOrInlineInput(
              node,
              label,
              "text-[9px] font-semibold opacity-80 truncate cursor-text",
            )}
            {noteBadge}
          </div>
          <div
            style={
              themed
                ? {
                    borderRadius: theme.radiusMd,
                    backgroundColor: theme.canvasBg,
                    color: theme.textMuted,
                  }
                : undefined
            }
            className="flex items-center justify-between rounded-[3px] border border-zinc-300 bg-white px-2 py-1 text-[9px] text-zinc-400"
          >
            <span className="truncate">{ph}</span>
            {node.role === "input.select" && <ChevronDown className="h-2.5 w-2.5 shrink-0" />}
          </div>
        </div>
      );
    }

    // 9. 안내/경고 배너
    if (node.role === "feedback.banner") {
      const bannerCopy =
        previewState === "error"
          ? (node.stateCopy?.error ?? "오류가 발생했어요. 다시 시도해 주세요.")
          : previewState === "empty"
            ? (node.stateCopy?.empty ?? label)
            : (node.stateCopy?.error ?? node.stateCopy?.empty ?? label);
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={
            themed
              ? {
                  borderRadius: theme.radiusMd,
                  borderColor: previewState === "error" ? theme.danger : undefined,
                }
              : undefined
          }
          className={`${baseFrame} flex items-center justify-between gap-2 border-[#f59e0b]/50 bg-[#fffbeb] px-2.5 py-1.5`}
        >
          {handles}
          <div
            style={themed && previewState === "error" ? { color: theme.danger } : undefined}
            className="flex items-center gap-1.5 min-w-0 text-[9px] font-medium text-[#92400e]"
          >
            <AlertCircle className="h-3 w-3 shrink-0 text-[#d97706]" />
            {renderTextOrInlineInput(node, bannerCopy, "truncate cursor-text")}
          </div>
          {noteBadge}
        </div>
      );
    }

    // 10. 인터랙티브 버튼 (포트 ● 클릭으로 연결 + 도착지 태그 표시)
    if (isInteractive) {
      const isPrimary = node.role === "action.primary" || node.role === "input.submit";
      const btnStyle: React.CSSProperties | undefined =
        themed && !isSelected && !isHovered && !isUnbound && !isWiringSource
          ? isPrimary
            ? {
                backgroundColor: theme.brandPrimary,
                borderColor: theme.brandPrimary,
                color: "#ffffff",
                borderRadius: theme.radiusMd,
              }
            : {
                backgroundColor: theme.subtleBg,
                borderColor: "rgba(15,23,42,0.18)",
                color: theme.textPrimary,
                borderRadius: theme.radiusMd,
              }
          : themed
            ? { borderRadius: theme.radiusMd }
            : undefined;

      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onMouseEnter={() => onHoverNode?.(node.uid)}
          onMouseLeave={() => onHoverNode?.(null)}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          style={btnStyle}
          className={`relative flex items-center justify-between gap-2 rounded-[4px] border px-2.5 ${
            compact ? "py-1" : "py-1.5"
          } ${
            isWiringSource
              ? "border-[#0d99ff] bg-[#0d99ff] text-white font-semibold ring-2 ring-[#0d99ff]/40"
              : isSelected || isHovered
                ? "border-[#0d99ff] bg-[#0d99ff] text-white font-semibold"
                : isUnbound
                  ? "border-rose-500 bg-rose-50 text-rose-800 font-semibold"
                  : isPrimary
                    ? "border-zinc-900 bg-zinc-900 text-white font-semibold"
                    : "border-zinc-300 bg-white text-zinc-800 font-medium"
          } ${onSelectNode ? "cursor-pointer hover:border-[#0d99ff]" : ""}`}
        >
          {handles}
          {renderTextOrInlineInput(node, label, "truncate text-[10px] cursor-text")}
          <div className="flex items-center gap-1.5 shrink-0">
            {noteBadge}
            {isUnbound && (
              <span className="rounded-[3px] bg-rose-600 px-1 py-0.2 text-[8px] font-semibold text-white">
                기능 미연결
              </span>
            )}
            {!compact && depth < 2 && linkHint && (
              <span
                className={`rounded-[3px] px-1 py-0.2 font-mono text-[8px] ${
                  isSelected || isHovered || isWiringSource
                    ? "bg-white/20 text-white"
                    : isPrimary
                      ? "bg-white/15 text-sky-100"
                      : "bg-[#eff8ff] text-[#0369a1]"
                }`}
              >
                {linkHint}
              </span>
            )}
            <button
              type="button"
              data-wf-port={node.uid}
              onClick={(e) => {
                e.stopPropagation();
                onStartWire?.(node.uid);
              }}
              title={
                isUnbound
                  ? "클릭해서 이동할 화면/동작 연결하기"
                  : `${linkHint ?? "동작"} (클릭해 연결 변경)`
              }
              className={`inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-[2px] border transition ${
                isWiringSource
                  ? "border-white bg-white text-[#0d99ff]"
                  : isUnbound
                    ? "border-rose-600 bg-rose-600 text-white hover:ring-2 hover:ring-rose-300"
                    : isSelected || isHovered
                      ? "border-white bg-white text-[#0d99ff]"
                      : "border-[#0d99ff] bg-[#0d99ff] text-white hover:ring-2 hover:ring-[#0d99ff]/40"
              }`}
            >
              <Link2 className="h-2 w-2" />
            </button>
          </div>
        </div>
      );
    }

    // 11. 가로 분할 행
    if (node.role === "layout.row") {
      const rowChildren = node.children
        .map((c) => nodes[c])
        .filter((n): n is StructureNode => Boolean(n));
      return (
        <div
          key={node.uid}
          data-wf-node={node.uid}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          className={`flex items-stretch gap-2 rounded-[4px] ${
            isSelected ? "ring-1 ring-[#0d99ff] p-0.5" : ""
          }`}
        >
          {rowChildren.map((child) => (
            <div key={child.uid} className="flex-1 min-w-0">
              {renderBlock(child, depth + 1)}
            </div>
          ))}
        </div>
      );
    }

    // 12. 일반 섹션 / 컨테이너
    const nested = node.children.map((c) => nodes[c]).filter((n): n is StructureNode => Boolean(n));

    return (
      <div
        key={node.uid}
        data-wf-node={node.uid}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        style={surfaceStyle}
        className={`${baseFrame} px-2.5 py-1.5 space-y-1.5`}
      >
        {handles}
        <div className="flex items-center justify-between gap-1">
          {renderTextOrInlineInput(
            node,
            label,
            "text-[9px] font-semibold opacity-80 truncate cursor-text",
          )}
          {noteBadge}
        </div>
        {!compact && nested.length > 0 && (
          <div className="space-y-1 border-t border-zinc-200 pt-1.5">
            {nested.map((child) => renderBlock(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const sidebarNode = flowChildren.find((c) => c.role === "navigation.sidebar");
  const mainFlowNodes = flowChildren.filter((c) => c.role !== "navigation.sidebar");

  return (
    <div
      style={
        themed
          ? {
              backgroundColor: theme.canvasBg,
              color: theme.textPrimary,
              borderRadius: theme.radiusLg,
              fontFamily: theme.fontFamily,
            }
          : undefined
      }
      className={`relative overflow-hidden rounded-[6px] border ${
        themed ? "border-[#0d99ff]/40" : "border-[#e4e4e7] bg-[#f8fafc] text-zinc-900"
      }`}
    >
      {/* 미니 창 상단 브라우저 바 */}
      {!compact && (
        <div
          style={themed ? { backgroundColor: theme.surfaceBg, color: theme.textMuted } : undefined}
          className="flex items-center justify-between border-b border-zinc-200 bg-white px-2.5 py-1 text-[9px] text-zinc-400"
        >
          <div className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-[1px] bg-zinc-300" />
            <span className="h-1.5 w-1.5 rounded-[1px] bg-zinc-300" />
            <span className="h-1.5 w-1.5 rounded-[1px] bg-zinc-300" />
          </div>
          <span className="font-mono">{screen.route}</span>
        </div>
      )}

      {/* 선택 화면 + 상태 배너 (loading / error / empty 테스트 시) */}
      {themed && previewState !== "default" && (
        <div
          className={`mx-2.5 mt-2 rounded-[4px] border px-2 py-1 text-[9px] font-semibold ${
            previewState === "error"
              ? "border-rose-400 bg-rose-50 text-rose-800"
              : previewState === "loading"
                ? "border-[#0d99ff]/40 bg-[#eff8ff] text-[#0369a1]"
                : "border-zinc-300 bg-zinc-100 text-zinc-700"
          }`}
        >
          {previewState === "loading"
            ? "로딩 중 스켈레톤 상태 미리보기"
            : previewState === "empty"
              ? "데이터 비어 있음 상태 미리보기"
              : "오류 발생 안내 상태 미리보기"}
        </div>
      )}

      <div className="relative p-2.5">
        {flowChildren.length === 0 ? (
          <div className="py-5 text-center text-[10px] text-zinc-400">빈 프레임</div>
        ) : sidebarNode ? (
          <div className="flex gap-2">
            <div
              style={themed ? { backgroundColor: theme.surfaceBg } : undefined}
              className="w-1/4 shrink-0 rounded-[4px] border border-zinc-200 bg-white p-1.5 space-y-1"
            >
              <div className="text-[8px] font-semibold truncate">
                {getNodeFriendlyLabel(sidebarNode)}
              </div>
              <div
                style={themed ? { backgroundColor: theme.brandPrimary } : undefined}
                className="h-1.5 w-full rounded-[1px] bg-[#0d99ff]/30"
              />
              <div className="h-1.5 w-3/4 rounded-[1px] bg-zinc-200" />
              <div className="h-1.5 w-4/5 rounded-[1px] bg-zinc-200" />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              {(compact ? mainFlowNodes.slice(0, 4) : mainFlowNodes).map((c) => renderBlock(c))}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {(compact ? flowChildren.slice(0, 4) : flowChildren).map((c) => renderBlock(c))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OverlayDetachedFrame({
  overlay,
  nodes,
  annotations = [],
  variant,
  themed = false,
  selectedUid,
  hoveredUid,
  onSelectNode,
  onHoverNode,
  onInlineEdit,
  onStartWire,
}: {
  overlay: StructureNode;
  nodes: Record<string, StructureNode>;
  annotations?: AnnotationNote[];
  variant?: DtcgVariantFile;
  themed?: boolean;
  selectedUid?: string | null;
  hoveredUid?: string | null;
  onSelectNode?: (uid: string) => void;
  onHoverNode?: (uid: string | null) => void;
  onInlineEdit?: (uid: string, propKey: "label" | "headline" | "title", value: string) => void;
  onStartWire?: (uid: string) => void;
}) {
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const theme = extractThemeTokens(themed ? variant : undefined);
  const isSelected = selectedUid === overlay.uid || hoveredUid === overlay.uid;
  const ovLabel = getNodeFriendlyLabel(overlay);
  const ovChildren = overlay.children
    .map((c) => nodes[c])
    .filter((n): n is StructureNode => Boolean(n));
  const ovNotes = annotations.filter(
    (n) => n.targetType === "node" && n.targetId === overlay.uid,
  ).length;

  const commitOverlayEdit = (targetNode: StructureNode) => {
    if (!onInlineEdit || editingUid !== targetNode.uid) return;
    const { propKey, current } = getInlineEditableProp(targetNode);
    const trimmed = editDraft.trim();
    setEditingUid(null);
    if (trimmed && trimmed !== current) {
      onInlineEdit(targetNode.uid, propKey, trimmed);
    }
  };

  return (
    <div
      data-wf-node={overlay.uid}
      onClick={(e) => {
        e.stopPropagation();
        onSelectNode?.(overlay.uid);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
          onSelectNode?.(overlay.uid);
        }
      }}
      className={`rounded-[7px] border bg-[#1b1b1e] p-2 transition cursor-pointer ${
        isSelected
          ? "border-[#14ae5c] ring-1 ring-[#14ae5c]/45"
          : "border-[#343438] hover:border-[#14ae5c]/70"
      }`}
    >
      <div
        style={
          themed
            ? {
                backgroundColor: theme.surfaceBg,
                color: theme.textPrimary,
                borderRadius: theme.radiusMd,
                fontFamily: theme.fontFamily,
              }
            : undefined
        }
        className="rounded-[5px] border border-[#14ae5c]/40 bg-[#f8fafc] p-2.5 text-zinc-900 space-y-2"
      >
        <div className="flex items-center justify-between gap-1.5 border-b border-zinc-200 pb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="rounded-[3px] bg-[#14ae5c]/15 px-1.5 py-0.2 text-[8px] font-semibold text-[#047857] shrink-0">
              {overlay.role === "overlay.modal" ? "모달" : "우측 서랍"}
            </span>
            {editingUid === overlay.uid ? (
              <input
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => commitOverlayEdit(overlay)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitOverlayEdit(overlay);
                  } else if (e.key === "Escape") {
                    setEditingUid(null);
                  }
                }}
                className="min-w-[80px] flex-1 rounded-[3px] border border-[#0d99ff] bg-white px-1 text-[10px] text-zinc-900 outline-none"
              />
            ) : (
              <span
                onDoubleClick={(e) => {
                  if (!onInlineEdit) return;
                  e.stopPropagation();
                  const { current } = getInlineEditableProp(overlay);
                  setEditingUid(overlay.uid);
                  setEditDraft(current);
                }}
                title="더블클릭해서 바로 수정"
                className="truncate text-[10px] font-semibold cursor-text"
              >
                {ovLabel}
              </span>
            )}
          </div>
          {ovNotes > 0 && (
            <span className="rounded-[3px] bg-[#fef9c3] px-1 text-[8px] font-semibold text-[#854d0e]">
              {ovNotes}
            </span>
          )}
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-4/5 rounded-[1px] bg-zinc-300" />
          <div className="h-1.5 w-3/5 rounded-[1px] bg-zinc-200" />
        </div>

        {ovChildren.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5 pt-0.5">
            {ovChildren.map((ch) => {
              const chSel = selectedUid === ch.uid || hoveredUid === ch.uid;
              const chUnbound =
                INTERACTIVE_ROLES.has(ch.role) &&
                (!ch.actionBinding || ch.actionBinding.type === "unbound");
              return (
                <div
                  key={ch.uid}
                  data-wf-node={ch.uid}
                  onMouseEnter={() => onHoverNode?.(ch.uid)}
                  onMouseLeave={() => onHoverNode?.(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNode?.(ch.uid);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      onSelectNode?.(ch.uid);
                    }
                  }}
                  style={
                    themed && !chSel && !chUnbound
                      ? { borderRadius: theme.radiusMd, backgroundColor: theme.subtleBg }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[9px] font-medium cursor-pointer ${
                    chSel
                      ? "border-[#0d99ff] bg-[#0d99ff] text-white"
                      : chUnbound
                        ? "border-rose-500 bg-rose-50 text-rose-800"
                        : "border-zinc-300 bg-white text-zinc-800 hover:border-[#0d99ff]"
                  }`}
                >
                  <span>{getNodeFriendlyLabel(ch)}</span>
                  {INTERACTIVE_ROLES.has(ch.role) && (
                    <button
                      type="button"
                      data-wf-port={ch.uid}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartWire?.(ch.uid);
                      }}
                      className={`h-2.5 w-2.5 rounded-[2px] ${
                        chUnbound ? "bg-rose-600" : "bg-[#0d99ff]"
                      }`}
                      title="클릭해 동작 연결"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
