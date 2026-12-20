import React, { useState, useEffect, useCallback, useRef } from "react";
import { AudioProvider } from "./context/AudioContext";
import { Header } from "./components/Header";
import { SearchBar, CommandItem } from "./components/SearchBar";
import { TabNav, TabKey, TAB_ORDER } from "./components/TabNav";
import { ToastContainer, ToastMessage } from "./components/ToastContainer";
import { HomeTab }    from "./components/tabs/HomeTab";
import { FlowTab }    from "./components/tabs/FlowTab";
import { LayerTab }   from "./components/tabs/LayerTab";
import { ProjectTab } from "./components/tabs/ProjectTab";
import { AlignTab }   from "./components/tabs/AlignTab";
import { FXTab }      from "./components/tabs/FXTab";
import { BeatTab }    from "./components/tabs/BeatTab";
import { SystemTab }  from "./components/tabs/SystemTab";
import { bridge } from "./lib/bridge";
import { CompInfo, RayneActionType } from "../shared/types";

const VALID_POLL_INTERVALS = [1000, 2000, 5000];

function readSavedPollMs(): number {
  const saved = Number(localStorage.getItem("raynetools_poll_ms"));
  return VALID_POLL_INTERVALS.includes(saved) ? saved : 2000;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>("home");
  const [slideDir, setSlideDir]   = useState<"left" | "right">("right");
  const [tabKey, setTabKey]       = useState(0);
  const prevTabRef                = useRef<TabKey>("home");
  const mainRef                   = useRef<HTMLElement>(null);
  const [compInfo, setCompInfo]   = useState<CompInfo | null>(null);
  const [loadingComp, setLoadingComp] = useState(false);
  const [toasts, setToasts]       = useState<ToastMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [pollMs, setPollMs]       = useState<number>(readSavedPollMs);

  const addToast = useCallback((type: "success" | "error" | "warning" | "info", text: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3800);
  }, []);

  const removeToast = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const refreshCompInfo = useCallback(async () => {
    setLoadingComp(true);
    try {
      const res = await bridge.dispatch("get_comp_info");
      setCompInfo(res.success && res.data ? (res.data as CompInfo) : null);
    } catch { setCompInfo(null); }
    finally  { setLoadingComp(false); }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (timer) clearInterval(timer);
      if (!document.hidden) {
        timer = setInterval(refreshCompInfo, pollMs);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      } else {
        refreshCompInfo();
        startPolling();
      }
    };

    if (!document.hidden) {
      refreshCompInfo();
    }
    startPolling();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshCompInfo, pollMs]);

  const handleTabChange = useCallback((tab: TabKey) => {
    if (tab === prevTabRef.current) return;
    const prevIdx = TAB_ORDER.indexOf(prevTabRef.current);
    const nextIdx = TAB_ORDER.indexOf(tab);
    setSlideDir(nextIdx >= prevIdx ? "right" : "left");
    prevTabRef.current = tab;
    setActiveTab(tab);
    setTabKey((k) => k + 1);
  }, []);

  // Each tab starts at the top of the panel
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [activeTab]);

  const handleExecuteCommand = useCallback(async (cmd: CommandItem) => {
    if (!cmd.action) {
      handleTabChange(cmd.tab);
      return;
    }
    try {
      const res = await bridge.dispatch(cmd.action as RayneActionType, cmd.payload as any);
      if (res.success) {
        addToast("success", res.message || `Executed ${cmd.label}.`);
        refreshCompInfo();
      } else {
        addToast("error", res.error || res.message || `Failed: ${cmd.label}.`);
      }
    } catch (err: any) {
      addToast("error", err?.message || `Failed: ${cmd.label}.`);
    }
  }, [addToast, handleTabChange, refreshCompInfo]);

  const tabProps = { onNotify: addToast, onRefreshComp: refreshCompInfo, searchQuery };

  return (
    <AudioProvider>
      <div className="flex h-screen w-full select-none flex-col overflow-hidden bg-canvas font-sans text-ink antialiased">
        <Header
          compInfo={compInfo}
          onRefresh={refreshCompInfo}
          isLoading={loadingComp}
          pollIntervalMs={pollMs}
          onPollIntervalChange={setPollMs}
        />
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          onExecuteCommand={handleExecuteCommand}
          onJumpToTab={handleTabChange}
        />

        {/* Main scrollable content area */}
        <main
          ref={mainRef}
          className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
        >
          <div
            key={tabKey}
            className={`${slideDir === "right" ? "rt-tab-right" : "rt-tab-left"} mx-auto flex w-full max-w-[640px] flex-col gap-3.5 px-3 pb-6 pt-1`}
          >
            {activeTab === "home"    && <HomeTab searchQuery={searchQuery} onNavigate={handleTabChange} />}
            {activeTab === "flow"    && <FlowTab    {...tabProps} />}
            {activeTab === "layer"   && <LayerTab   {...tabProps} />}
            {activeTab === "project" && <ProjectTab {...tabProps} />}
            {activeTab === "align"   && <AlignTab   {...tabProps} />}
            {activeTab === "fx"      && <FXTab      {...tabProps} />}
            {activeTab === "audio"   && <BeatTab    {...tabProps} />}
            {activeTab === "system"  && <SystemTab  {...tabProps} />}
          </div>
        </main>

        <TabNav activeTab={activeTab} onTabChange={handleTabChange} />
        <ToastContainer toasts={toasts} onDismiss={removeToast} />
      </div>
    </AudioProvider>
  );
};
