import { useEffect } from "react";
import { CenterCanvas } from "./components/CenterCanvas";
import { LeftPanel } from "./components/LeftPanel";
import { RightPanel } from "./components/RightPanel";
import { TopBar } from "./components/TopBar";
import { useStudioStore } from "./store";

export function App() {
  const { fetchWorkspace, connectWs } = useStudioStore();

  useEffect(() => {
    void fetchWorkspace();
    const disconnect = connectWs();
    return () => disconnect();
  }, [fetchWorkspace, connectWs]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#111214] text-zinc-100">
      <TopBar />
      <div className="flex flex-1 overflow-hidden">
        <LeftPanel />
        <CenterCanvas />
        <RightPanel />
      </div>
    </div>
  );
}
