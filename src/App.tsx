import { ReactFlowProvider } from "@xyflow/react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import { useEffect } from "react";
import Flow from "./pages/Flow";
import About from "./pages/About";
import Admin from "./pages/Admin";
// import TestPage from "./discarded_components/TestPage";

import { DnDProvider } from "./context/DnDContext";
import { CanvasProvider } from "./context/CanvasContext";
import { AppProvider } from "./context/AppContext";
import { NodeProvider } from "./context/NodeContext";
import { useSearchParams } from "react-router-dom";

//--- ONLY UNCOMMENT ONE OF THESE (depending on which backend server you're running.).... ---//
// USE THIS LOCAL ONE for local development:
//const backend_url = "http://localhost:3000";

// TURN THIS ONLINE ONE back on before "npm build" + deploy to Vercel:
const backend_url = "https://snailbunny.site";

function AppContent() {
  const [searchParams] = useSearchParams();

  // system_id: "boba" (default), "kiki" (no prompt combination), "submission_form" (separate page)
  const system_id = searchParams.get("system_id") ?? "boba";

  // p_id: participant identifier — no p_id means browser-only save
  const p_id = searchParams.get("p_id") ?? null;

  // Legacy condition param (keep for compatibility during migration)
  let condition = searchParams.get("con");
  if (condition === "A" || condition === "a") {
    condition = "control";
  } else {
    condition = "experimental";
  }

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) event.preventDefault();
    };
    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => window.removeEventListener("wheel", handleWheel);
  }, []);

  return (
    <AppProvider backend={backend_url} condition={condition}>
      <CanvasProvider>
        <DnDProvider>
          <ReactFlowProvider>
            <NodeProvider>
              <div className="relative h-screen w-screen overflow-hidden">
                <Routes>
                  <Route path="/about" element={<About />} />
                  {/* <Route path="/test" element={<TestPage />} /> */}
                  <Route path="/admin" element={<Admin />} />
                  <Route
                    path="/"
                    element={
                      <div className="flex" style={{ height: "100vh", width: "100vw", overflow: "hidden" }}>
                        {/* TODO: DatabaseBrowser left panel goes here */}
                        <div style={{ flex: 1, height: "100%", overflow: "hidden" }}>
                          <Flow />
                        </div>
                      </div>
                    }
                  />
                </Routes>
              </div>
            </NodeProvider>
          </ReactFlowProvider>
        </DnDProvider>
      </CanvasProvider>
    </AppProvider>
  );
}

export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}
