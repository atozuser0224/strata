import type {
  ActionBinding,
  LockScope,
  NodeState,
  Role,
  StrataDiagnostic,
  StrataWorkspace,
} from "@strata-ui/ir-schema";
import {
  type InterviewAnswers,
  type PersonaRehearsalReport,
  type ResolvedContract,
  rehearsePersonaJourney,
} from "@strata-ui/patch-engine";
import { create } from "zustand";

export type StudioTab = "Canvas" | "Export";
export type LegacyStudioTab = StudioTab | "Brief" | "Flow" | "Structure" | "Variants" | "Motion";
export type PreviewState = "default" | "loading" | "empty" | "error";
export type RightPanelMode = "inspector" | "guard" | "theme";

function normalizeTab(tab?: LegacyStudioTab): StudioTab {
  if (tab === "Export") return "Export";
  return "Canvas";
}

interface StudioState {
  workspace: StrataWorkspace | null;
  resolved: ResolvedContract | null;
  diagnostics: StrataDiagnostic[];
  activeTab: StudioTab;
  previewState: PreviewState;
  selectedNodeUid: string | null;
  selectedEdgeId: string | null;
  selectedScreenThemed: boolean;
  wiringFromUid: string | null;
  canvasZoom: number;
  wsConnected: boolean;
  conflictDrawerOpen: boolean;
  briefModalOpen: boolean;
  showGlobalNav: boolean;
  exportResult: {
    status: "idle" | "exported" | "blocked";
    message?: string;
    unboundNodes?: Array<{ uid: string; message: string }>;
    checksums?: Record<string, string>;
    files?: Record<string, string>;
  };
  motionNodeStates: Record<string, NodeState>;
  interviewStep: number;
  interviewAnswers: Partial<InterviewAnswers>;
  rightPanelMode: RightPanelMode;
  rehearsalReport: PersonaRehearsalReport | null;

  setActiveTab: (tab: StudioTab) => void;
  setPreviewState: (state: PreviewState) => void;
  setSelectedNodeUid: (uid: string | null) => void;
  setSelectedEdgeId: (edgeId: string | null) => void;
  setSelectedScreenThemed: (themed: boolean) => void;
  setWiringFromUid: (uid: string | null) => void;
  setCanvasZoom: (zoom: number) => void;
  setConflictDrawerOpen: (open: boolean) => void;
  setBriefModalOpen: (open: boolean) => void;
  setShowGlobalNav: (show: boolean) => void;
  triggerMotionState: (uid: string, toState: NodeState) => void;
  setInterviewStep: (step: number) => void;
  setInterviewAnswer: (key: keyof InterviewAnswers, value: string) => void;
  setRightPanelMode: (mode: RightPanelMode) => void;
  runRehearsal: () => void;

  fetchWorkspace: () => Promise<void>;
  connectWs: () => () => void;
  mutate: (body: Record<string, unknown>) => Promise<unknown>;
  runExport: (allowDraft?: boolean) => Promise<void>;
  toggleNodeLock: (uid: string, currentScope?: LockScope) => Promise<void>;
  bindNodeAction: (uid: string, actionBinding: ActionBinding) => Promise<void>;
  cherryPickRole: (fromVariantId: string, toVariantId: string, role: Role) => Promise<void>;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  workspace: null,
  resolved: null,
  diagnostics: [],
  activeTab: "Canvas",
  previewState: "default",
  selectedNodeUid: null,
  selectedEdgeId: null,
  selectedScreenThemed: true,
  wiringFromUid: null,
  canvasZoom: 1,
  wsConnected: false,
  conflictDrawerOpen: false,
  briefModalOpen: false,
  showGlobalNav: false,
  exportResult: { status: "idle" },
  motionNodeStates: {},
  interviewStep: 0,
  interviewAnswers: { appName: "" },
  rightPanelMode: "inspector",
  rehearsalReport: null,

  setActiveTab: (activeTab) => set({ activeTab, conflictDrawerOpen: false }),
  setPreviewState: (previewState) => set({ previewState }),
  setSelectedNodeUid: (selectedNodeUid) => set({ selectedNodeUid }),
  setSelectedEdgeId: (selectedEdgeId) => set({ selectedEdgeId }),
  setSelectedScreenThemed: (selectedScreenThemed) => set({ selectedScreenThemed }),
  setWiringFromUid: (wiringFromUid) => set({ wiringFromUid }),
  setCanvasZoom: (canvasZoom) => set({ canvasZoom }),
  setConflictDrawerOpen: (conflictDrawerOpen) => set({ conflictDrawerOpen }),
  setBriefModalOpen: (briefModalOpen) => set({ briefModalOpen }),
  setShowGlobalNav: (showGlobalNav) => set({ showGlobalNav }),
  triggerMotionState: (uid, toState) =>
    set((s) => ({
      motionNodeStates: { ...s.motionNodeStates, [uid]: toState },
    })),
  setInterviewStep: (interviewStep) => set({ interviewStep }),
  setInterviewAnswer: (key, value) =>
    set((s) => ({
      interviewAnswers: { ...s.interviewAnswers, [key]: value },
    })),
  setRightPanelMode: (rightPanelMode) => set({ rightPanelMode }),
  runRehearsal: () => {
    const ws = get().workspace;
    if (!ws) return;
    set({ rehearsalReport: rehearsePersonaJourney(ws) });
  },

  fetchWorkspace: async () => {
    const res = await fetch("/api/workspace");
    if (!res.ok) return;
    const data = (await res.json()) as {
      workspace: StrataWorkspace;
      resolved: ResolvedContract;
      diagnostics: StrataDiagnostic[];
    };
    set({
      workspace: data.workspace,
      resolved: data.resolved,
      diagnostics: data.diagnostics,
      rehearsalReport: rehearsePersonaJourney(data.workspace),
    });
  },

  connectWs: () => {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    ws.onopen = () => set({ wsConnected: true });
    ws.onclose = () => set({ wsConnected: false });
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          control?: {
            activeTab?: LegacyStudioTab;
            previewState?: PreviewState;
            selectedNodeUid?: string | null;
            selectedEdgeId?: string | null;
            rightPanelMode?: RightPanelMode | "rehearsal";
            interviewStep?: number;
            showGlobalNav?: boolean;
            conflictDrawerOpen?: boolean;
            briefModalOpen?: boolean;
          };
        };
        if (msg.type === "STUDIO_CONTROL" && msg.control) {
          const c = msg.control;
          const mappedRightMode: RightPanelMode | undefined =
            c.rightPanelMode === "rehearsal"
              ? "guard"
              : c.rightPanelMode
                ? c.rightPanelMode
                : c.activeTab === "Variants"
                  ? "theme"
                  : undefined;

          set((s) => ({
            activeTab: c.activeTab ? normalizeTab(c.activeTab) : s.activeTab,
            previewState: c.previewState ?? s.previewState,
            selectedNodeUid:
              c.selectedNodeUid !== undefined ? c.selectedNodeUid : s.selectedNodeUid,
            selectedEdgeId: c.selectedEdgeId !== undefined ? c.selectedEdgeId : s.selectedEdgeId,
            rightPanelMode: mappedRightMode ?? s.rightPanelMode,
            briefModalOpen:
              c.briefModalOpen !== undefined
                ? c.briefModalOpen
                : c.activeTab === "Brief"
                  ? true
                  : s.briefModalOpen,
            interviewStep: c.interviewStep !== undefined ? c.interviewStep : s.interviewStep,
            showGlobalNav: c.showGlobalNav !== undefined ? c.showGlobalNav : s.showGlobalNav,
            conflictDrawerOpen:
              c.conflictDrawerOpen !== undefined
                ? c.conflictDrawerOpen
                : c.activeTab || c.rightPanelMode
                  ? false
                  : s.conflictDrawerOpen,
          }));
          return;
        }
      } catch {
        // Fallback to workspace refresh
      }
      void get().fetchWorkspace();
    };
    return () => ws.close();
  },

  mutate: async (body) => {
    const res = await fetch("/api/mutate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { result: unknown };
    await get().fetchWorkspace();
    return data.result;
  },

  runExport: async (allowDraft = false) => {
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ allowDraft }),
    });
    const data = (await res.json()) as {
      status: "exported" | "blocked";
      message?: string;
      unboundNodes?: Array<{ uid: string; message: string }>;
      checksums?: Record<string, string>;
      files?: Record<string, string>;
    };
    set({ exportResult: data });
  },

  toggleNodeLock: async (uid, currentScope) => {
    if (!currentScope) {
      await get().mutate({
        action: "lock",
        targetId: uid,
        targetType: "node",
        scope: "structure",
      });
    } else if (currentScope === "structure") {
      await get().mutate({
        action: "lock",
        targetId: uid,
        targetType: "node",
        scope: "full",
      });
    } else {
      await get().mutate({ action: "unlock", targetId: uid });
    }
  },

  bindNodeAction: async (uid, actionBinding) => {
    await get().mutate({
      action: "bind-action",
      actor: "user",
      uid,
      actionBinding,
    });
  },

  cherryPickRole: async (fromVariantId, toVariantId, role) => {
    await get().mutate({
      action: "cherry-pick",
      fromVariantId,
      toVariantId,
      roles: [role],
    });
  },
}));
