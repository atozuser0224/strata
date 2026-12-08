import { DndContext, type DragEndEvent, closestCenter } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { INTERACTIVE_ROLES, type Role, type StructureNode } from "@strata-ui/ir-schema";
import {
  ArrowDown,
  ArrowUp,
  Component,
  GripVertical,
  Hash,
  Lock,
  LockOpen,
  MessageSquareWarning,
  PanelRight,
  Plus,
  Square,
  TextCursorInput,
  Trash2,
  Type,
} from "lucide-react";
import { useState } from "react";
import { ROLE_KO_LABELS, getNodeFriendlyLabel } from "../ko-labels";
import { analyzeScreenGuard } from "../sketch-helpers";
import { useStudioStore } from "../store";

function RoleIcon({ role }: { role: Role }) {
  if (role === "layout.page" || role === "navigation.top")
    return <Hash className="h-3 w-3 shrink-0 text-[#0d99ff]" />;
  if (role.startsWith("layout.")) return <Square className="h-3 w-3 shrink-0 text-neutral-400" />;
  if (role.startsWith("action.") || role === "input.submit")
    return <Component className="h-3 w-3 shrink-0 text-[#0d99ff]" />;
  if (role.startsWith("overlay."))
    return <PanelRight className="h-3 w-3 shrink-0 text-[#ffa629]" />;
  if (role.startsWith("feedback."))
    return <MessageSquareWarning className="h-3 w-3 shrink-0 text-[#ffa629]" />;
  if (role.startsWith("input."))
    return <TextCursorInput className="h-3 w-3 shrink-0 text-[#14ae5c]" />;
  if (role === "content.hero") return <Type className="h-3 w-3 shrink-0 text-neutral-300" />;
  return <Square className="h-3 w-3 shrink-0 text-neutral-400" />;
}

function SortableNodeItem({
  node,
  parentUid,
  isRoot,
  depth,
  selected,
  lockScope,
  onSelect,
  onToggleLock,
  onMove,
  onRemove,
}: {
  node: StructureNode;
  parentUid?: string;
  isRoot: boolean;
  depth: number;
  selected: boolean;
  lockScope?: "full" | "structure" | "style";
  onSelect: () => void;
  onToggleLock: () => void;
  onMove: (dir: "up" | "down") => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: node.uid,
  });

  const isDead =
    INTERACTIVE_ROLES.has(node.role) &&
    (!node.actionBinding || node.actionBinding.type === "unbound");

  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    transition,
    paddingLeft: `${8 + depth * 12}px`,
  };

  const friendly = getNodeFriendlyLabel(node);
  const roleKo = ROLE_KO_LABELS[node.role] ?? node.role;

  return (
    <div
      ref={setNodeRef}
      style={style}
      title={`${friendly} (${roleKo})`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect();
      }}
      className={`group flex h-7 items-center justify-between rounded-[4px] pr-1 text-[11px] cursor-pointer transition ${
        selected
          ? "bg-[#0d99ff]/25 text-white font-medium"
          : "text-neutral-300 hover:bg-[#383838]/70"
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          {...attributes}
          {...listeners}
          className="cursor-grab text-neutral-600 opacity-0 group-hover:opacity-100 hover:text-neutral-300"
        >
          <GripVertical className="h-2.5 w-2.5" />
        </span>
        <RoleIcon role={node.role} />
        <span className="truncate">{friendly}</span>
        {isDead && (
          <span className="shrink-0 rounded-[3px] bg-[#f24822]/20 px-1 py-0.2 text-[9px] font-semibold text-[#ff8b73]">
            기능 미연결
          </span>
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {!isRoot && parentUid && (
          <>
            <button
              type="button"
              title="위로 이동"
              onClick={(e) => {
                e.stopPropagation();
                onMove("up");
              }}
              className="rounded-[3px] p-0.5 text-neutral-500 opacity-0 group-hover:opacity-100 hover:text-white"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="아래로 이동"
              onClick={(e) => {
                e.stopPropagation();
                onMove("down");
              }}
              className="rounded-[3px] p-0.5 text-neutral-500 opacity-0 group-hover:opacity-100 hover:text-white"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
            {!lockScope && (
              <button
                type="button"
                title="요소 지우기"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove();
                }}
                className="rounded-[3px] p-0.5 text-neutral-500 opacity-0 group-hover:opacity-100 hover:text-[#f24822]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </>
        )}
        <button
          type="button"
          title={
            lockScope === "full"
              ? "전체 잠금됨 (AI 수정 불가)"
              : lockScope === "structure"
                ? "구조 잠금됨"
                : "잠금 설정 (AI가 덮어쓰지 못하게 보호)"
          }
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          className={`rounded-[3px] p-0.5 transition ${
            lockScope === "full"
              ? "text-[#ffa629]"
              : lockScope === "structure"
                ? "text-[#0d99ff]"
                : "text-neutral-500 opacity-0 group-hover:opacity-100 hover:text-neutral-200"
          }`}
        >
          {lockScope ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
        </button>
      </div>
    </div>
  );
}

export function LeftPanel() {
  const {
    workspace,
    resolved,
    diagnostics,
    selectedNodeUid,
    setSelectedNodeUid,
    setActiveTab,
    toggleNodeLock,
    mutate,
  } = useStudioStore();
  const [addingScreen, setAddingScreen] = useState(false);
  const [newScreenTitle, setNewScreenTitle] = useState("");

  if (!workspace || !resolved) return null;

  const activeScreenId = workspace.project.activeScreenId;
  const activeScreen = resolved.resolvedStructure.screens[activeScreenId];

  const screenNodes: Array<{ node: StructureNode; parentUid?: string; depth: number }> = [];
  if (activeScreen) {
    const visited = new Set<string>();
    const walk = (uid: string, parentUid: string | undefined, depth: number) => {
      if (visited.has(uid)) return;
      visited.add(uid);
      const n = resolved.resolvedStructure.nodes[uid];
      if (!n) return;
      screenNodes.push({ node: n, parentUid, depth });
      for (const c of n.children) walk(c, uid, depth + 1);
    };
    walk(activeScreen.rootNodeUid, undefined, 0);
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !activeScreen) return;
    const rootNode = resolved.resolvedStructure.nodes[activeScreen.rootNodeUid];
    if (!rootNode) return;
    const oldIdx = rootNode.children.indexOf(String(active.id));
    const newIdx = rootNode.children.indexOf(String(over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    const nextChildren = [...rootNode.children];
    const [moved] = nextChildren.splice(oldIdx, 1);
    if (moved) nextChildren.splice(newIdx, 0, moved);
    void mutate({
      action: "patch",
      actor: "user",
      stage: "stage1_structure",
      layer: "structure",
      patches: [
        {
          op: "replace",
          path: `/nodes/${rootNode.uid}/children`,
          value: nextChildren,
        },
      ],
    });
  };

  const handleAddUnboundButton = () => {
    if (!activeScreen) return;
    const rootNode = resolved.resolvedStructure.nodes[activeScreen.rootNodeUid];
    if (!rootNode) return;
    const uid = `node_btn_${Date.now().toString().slice(-4)}`;
    void mutate({
      action: "patch",
      actor: "user",
      stage: "stage1_structure",
      layer: "structure",
      patches: [
        {
          op: "add",
          path: `/nodes/${uid}`,
          value: {
            uid,
            semanticName: `NewButton${uid.slice(-4)}`,
            role: "action.secondary",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default"],
            props: { label: "새 버튼" },
            actionBinding: { type: "unbound" },
          },
        },
        {
          op: "replace",
          path: `/nodes/${rootNode.uid}/children`,
          value: [...rootNode.children, uid],
        },
      ],
    });
    setSelectedNodeUid(uid);
  };

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-[#343438] bg-[#242427] select-none">
      {/* 페이지 / 화면 목록 */}
      <div className="border-b border-[#383838] p-2.5">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold text-neutral-300">
            페이지 ({Object.keys(resolved.resolvedStructure.screens).length})
          </span>
          <button
            type="button"
            title="새 화면 추가"
            onClick={() => setAddingScreen(!addingScreen)}
            className="flex h-5 w-5 items-center justify-center rounded-[4px] text-neutral-400 hover:bg-[#383838] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {addingScreen && (
          <form
            className="mb-2 flex gap-1 px-0.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newScreenTitle.trim()) return;
              void mutate({ action: "add-screen", title: newScreenTitle.trim() });
              setNewScreenTitle("");
              setAddingScreen(false);
            }}
          >
            <input
              placeholder="화면 이름 (예: 마이페이지)"
              value={newScreenTitle}
              onChange={(e) => setNewScreenTitle(e.target.value)}
              className="flex-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none focus:border-[#0d99ff]"
            />
            <button
              type="submit"
              className="rounded-[4px] bg-[#0d99ff] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#0c8ce9]"
            >
              추가
            </button>
          </form>
        )}

        <div className="space-y-0.5 max-h-48 overflow-y-auto">
          {Object.values(resolved.resolvedStructure.screens).map((scr) => {
            const rootNode = resolved.resolvedStructure.nodes[scr.rootNodeUid];
            const firstHero = rootNode?.children
              .map((c) => resolved.resolvedStructure.nodes[c])
              .find((n) => n?.role === "content.hero");
            const displayTitle =
              (typeof firstHero?.props?.headline === "string" && firstHero.props.headline) ||
              scr.name;
            const isEntry = resolved.resolvedFlow.entryScreenId === scr.screenId;
            const isActive = scr.screenId === activeScreenId;
            const guard = analyzeScreenGuard(scr, resolved.resolvedStructure.nodes, diagnostics);
            const hasWarning =
              guard.unboundButtonUids.length > 0 || guard.isDeadEnd || guard.isUnreachable;

            return (
              <div
                key={scr.screenId}
                className={`group flex h-7 items-center justify-between rounded-[4px] px-2 text-[11px] transition ${
                  isActive
                    ? "bg-[#383838] font-medium text-white"
                    : "text-neutral-400 hover:bg-[#383838]/60 hover:text-neutral-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("Canvas");
                    void mutate({ action: "set-active-screen", screenId: scr.screenId });
                  }}
                  className="flex flex-1 items-center gap-1.5 text-left min-w-0"
                >
                  <Hash
                    className={`h-3 w-3 shrink-0 ${isActive ? "text-[#0d99ff]" : "text-neutral-500"}`}
                  />
                  <span className="truncate flex-1">{displayTitle}</span>
                  {hasWarning && (
                    <span
                      title="기능 누락/미연결 버튼 확인 필요"
                      className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[#f24822]"
                    />
                  )}
                  <span className="font-mono text-[10px] text-neutral-500 shrink-0">
                    {scr.route}
                  </span>
                </button>
                {!isEntry && Object.keys(resolved.resolvedStructure.screens).length > 1 && (
                  <button
                    type="button"
                    title="화면 삭제"
                    onClick={() => void mutate({ action: "remove-screen", screenId: scr.screenId })}
                    className="ml-1 rounded-[3px] p-0.5 text-neutral-500 opacity-0 group-hover:opacity-100 hover:text-[#f24822]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 레이어 계층 */}
      <div className="flex items-center justify-between border-b border-[#383838] px-3 py-2">
        <span className="text-[11px] font-semibold text-neutral-300">레이어</span>
        <button
          type="button"
          data-testid="add-button-node"
          onClick={handleAddUnboundButton}
          className="flex items-center gap-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-0.5 text-[10px] font-medium text-neutral-200 hover:border-[#0d99ff] hover:text-white"
        >
          <Plus className="h-3 w-3 text-[#0d99ff]" />
          <span>버튼 추가</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={screenNodes.map((n) => n.node.uid)}
            strategy={verticalListSortingStrategy}
          >
            {screenNodes.map(({ node, parentUid, depth }) => (
              <SortableNodeItem
                key={node.uid}
                node={node}
                parentUid={parentUid}
                isRoot={node.uid === activeScreen?.rootNodeUid}
                depth={depth}
                selected={selectedNodeUid === node.uid}
                lockScope={workspace.overrides.locks[node.uid]?.scope}
                onSelect={() => setSelectedNodeUid(node.uid)}
                onToggleLock={() =>
                  void toggleNodeLock(node.uid, workspace.overrides.locks[node.uid]?.scope)
                }
                onMove={(direction) => {
                  if (parentUid) {
                    void mutate({ action: "move-node", parentUid, uid: node.uid, direction });
                  }
                }}
                onRemove={() => void mutate({ action: "remove-node", uid: node.uid })}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      <div className="flex items-center gap-1.5 border-t border-[#383838] px-3 py-2 text-[10px] text-neutral-500">
        <Lock className="h-2.5 w-2.5 text-[#ffa629]" />
        <span>자물쇠를 잠그면 AI가 임의로 변경하지 않아요</span>
      </div>
    </aside>
  );
}
