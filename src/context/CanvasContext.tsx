import { createContext, useContext, useState, useCallback } from "react";
import axios from "axios";
import { useAppContext } from "./AppContext";
import { type ReactFlowJsonObject } from "@xyflow/react";
import { exportHistoryBundle } from "../utils/historyStore";


interface CanvasContextType {
  canvasID: string;
  canvasName: string;
  setCanvasName: (canvasName: string) => void;
  saveCanvas: (canvasData: ReactFlowJsonObject, canvasIDToSave?: string, canvasNameToSave?: string) => void;
  pullCanvas: (canvasID: string) => Promise<{ canvasData: ReactFlowJsonObject, canvasName: string, timestamp: string } | null>;
  quickSaveToBrowser: (canvasData: ReactFlowJsonObject, targetCanvasID?: string, targetCanvasName?: string) => void;
  pullCanvasFromBrowser: (canvasID: string) => ReactFlowJsonObject | null;
  lastSaved: string;
  setLastSaved: (timestamp: string) => void;
}

const CanvasContext = createContext<CanvasContextType | undefined>(undefined);

export const CanvasProvider = ({ children }: { children: React.ReactNode }) => {
  const { userID, backend, loginStatus } = useAppContext();
  // const [searchParams] = useSearchParams();
  // const { setNodes } = useNodeContext();

  const canvasID = userID ? `${userID}-0` : "browser";
  const [canvasName, setCanvasName] = useState<string>("Untitled");
  const [lastSaved, setLastSaved] = useState<string>("Never");

  const quickSaveToBrowser = useCallback((canvasData: ReactFlowJsonObject, targetCanvasID?: string, targetCanvasName?: string) => {
    const idToSave = targetCanvasID || canvasID;
    try {
      const { nodes, edges, viewport } = canvasData;
      //console.log("saving canvas to browser:", idToSave);
      localStorage.setItem(`${idToSave}`, JSON.stringify({ nodes, edges, viewport }));
      if (targetCanvasName){
        localStorage.setItem(`${idToSave}-name`, targetCanvasName);
      }
    } catch (error) {
      console.error("Error saving canvas to browser:", error);
    }
  }, [canvasID]);


  const pullCanvas = useCallback(async (canvasID: string): Promise<{ canvasData: ReactFlowJsonObject, canvasName: string, timestamp: string } | null> => {
    try {
      const response = await axios.get(`${backend}/api/get-canvas/${canvasID}`);
      
      if (response.status === 200 && response.data.success) {
        console.log("response.data FROM BACKEND after pulling canvas:", response.data);
        const { canvasName, nodes, edges, viewport } = response.data.canvas;
        const timestamp = response.data['timestamp'];
        // Ensure the edges and nodes are parsed correctly if they are in string format
        const parsedEdges = typeof edges === 'string' ? JSON.parse(edges) : edges;
        const parsedNodes = typeof nodes === 'string' ? JSON.parse(nodes) : nodes;

        // Construct and return the data structure
        const canvasData: ReactFlowJsonObject = {
          nodes: parsedNodes || [],
          edges: parsedEdges || [],
          viewport: viewport || { x: 0, y: 0, zoom: 1 }, // Default viewport if not provided
        };

        console.log(`Loaded canvas "${canvasName}" (ID: ${canvasID}) with ${parsedNodes.length} nodes and ${parsedEdges.length} edges and timestamp: ${timestamp}`);
        
        return { canvasData, canvasName, timestamp };
      }
    } catch (error) {
      console.error("Error loading canvas:", error);
    }
    return null;
  }, [backend]);
  

  const pullCanvasFromBrowser = (canvasID: string) => {
    try {
      const storedCanvas = localStorage.getItem(`${canvasID}`);
      if (storedCanvas) {
        console.log("canvas context found canvasID:", canvasID, JSON.parse(storedCanvas));
        return JSON.parse(storedCanvas);
      } else {
        console.warn("No canvas found for:", canvasID);
      }
    } catch (error) {
      console.error("Error loading canvas from browser:", error);
    }
    return null;
  };

  const saveCanvas = useCallback(async (canvasData: ReactFlowJsonObject, canvasIDToSave?: string, canvasNameToSave?: string) => {
       canvasIDToSave = canvasIDToSave || canvasID;
    canvasNameToSave = canvasNameToSave || canvasName || "Untitled";
    if (loginStatus != "logged in"){
      console.error("You have to log in before you can create a new canvas. You are currently... ", loginStatus);
      return;
    }

    if (!canvasData) {
      console.error("No canvas data provided. Cannot save.");
      return;
    }

    try {
      const timestamp = new Date().toISOString();
      
      await axios.post(`${backend}/api/save-canvas`, {
        userID,
        canvasID: canvasIDToSave,
        canvasName: canvasNameToSave,
        canvasJSONObject: canvasData,
        timestamp
      });
      setLastSaved(timestamp);
      console.log("saved canvas:", canvasIDToSave, canvasNameToSave, " at ", timestamp);

      // Fire-and-forget: sync local IndexedDB action history to backend
      exportHistoryBundle(canvasIDToSave).then(bundle => {
        axios.post(`${backend}/api/sync-history/${canvasIDToSave}`, {
          actions: bundle.actions,
          nodeLedger: bundle.nodeLedger,
        }).catch(err => console.warn("History sync failed (non-critical):", err));
      }).catch(err => console.warn("History export failed (non-critical):", err));

    } catch (error) {
      console.error("Error saving canvas:", error);
    }
  }, [backend, userID, canvasID, canvasName, loginStatus]);


  return (
    <CanvasContext.Provider value={{ canvasID, canvasName, setCanvasName, saveCanvas, pullCanvas, quickSaveToBrowser, pullCanvasFromBrowser, lastSaved, setLastSaved }}>
      {children}
    </CanvasContext.Provider>
  );
};

export const useCanvasContext = () => {
  const context = useContext(CanvasContext);
  if (!context) {
    throw new Error("useCanvasContext must be used within a CanvasProvider");
  }
  return context;
};
