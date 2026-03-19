import React, { useEffect, createContext, useContext, useState, useCallback, useRef } from 'react';
import { 
  Node, 
  Edge, 
  ReactFlowJsonObject, 
  Viewport,   
  applyNodeChanges,
  getIncomers,
  getOutgoers,
  getConnectedEdges,
  applyEdgeChanges,
  addEdge
  } from '@xyflow/react';
import { TextScrapData, ImageScrapData, Chunk, AppNode } from '../nodes/types';
import { wordsToString } from '../utils/utilityFunctions';
import { pickNodeColor } from '../nodes';
import {useSearchParams} from "react-router-dom";
import { useAppContext } from './AppContext';
import { useCanvasContext } from './CanvasContext';

import { debounce } from 'lodash';
import {v4 as uuidv4} from 'uuid';
import {
  appendHistoryAction,
  appendNodeLedgerRecord,
  makeHistoryAction,
  makeNodeLedgerTombstone,
  makeNodeLedgerUpsert,
} from '../utils/historyStore';


export type SelectedChunk = { nodeId: string; chunkId: string };

interface NodeContextProps {
  nodes: Node<any>[]; // Keep nodes generic
  edges: Edge<any>[]; // Keep edges generic
  currentViewport: Viewport;
  handleOnNodesChange: (changes: any) => void;
  handleOnEdgesChange: (changes: any) => void;
  onNodesDelete: (deleted: any[]) => void;
  deleteNodeById: (nodeId: string) => void;
  drawEdge: (parentNodeId: string, newNodeId: string, updatedNodes: AppNode[]) => void;
  setNodes: React.Dispatch<React.SetStateAction<Node<any>[]>>; // Keep setNodes generic
  setEdges: React.Dispatch<React.SetStateAction<Edge<any>[]>>; // Keep setEdges generic
  canvasToObject: () => ReactFlowJsonObject;
  mergeNodes: (nodeIds: string[]) => void;
  saveCurrentViewport: (viewport: Viewport) => void;
  /** The single globally-selected chunk across the entire canvas. null = no chunk selected. */
  selectedChunk: SelectedChunk | null;
  setSelectedChunk: (sel: SelectedChunk | null) => void;
  logChunkEditAction: (args: { nodeId: string; chunkId: string; oldText: string; newText: string }) => void;
  appendNodeSnapshotToLedger: (node: Node<any>) => void;
}

const NodeContext = createContext<NodeContextProps | undefined>(undefined);

export const NodeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
 
  const { loginStatus, userID } = useAppContext(); //userID, backend
  const { canvasName, canvasID, quickSaveToBrowser, saveCanvas } = useCanvasContext();  //setCanvasName//the nodes as saved to the context and database
  const [searchParams] = useSearchParams();

  const userParam = searchParams.get('user');
  const canvasParam = searchParams.get('canvas');
  
  const [nodes, setNodes] = useState<Node<any>[]>([]); // Keep nodes state generic
  const [edges, setEdges] = useState<Edge<any>[]>([]); // Keep edges state generic
  const [currentViewport, setCurrentViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const [selectedChunk, setSelectedChunk] = useState<SelectedChunk | null>(null);
  const seenNodeIdsRef = useRef<Set<string>>(new Set());
  const initializedLedgerRef = useRef(false);
  const lastViewportLogRef = useRef(0);

  
  const saveCurrentViewport = useCallback((viewport: Viewport) => {
    setCurrentViewport(viewport);

    const now = Date.now();
    if (now - lastViewportLogRef.current > 10000) {
      lastViewportLogRef.current = now;
      void appendHistoryAction(
        makeHistoryAction({
          canvasId: canvasID,
          userId: userID,
          actionType: 'viewport_changed',
          payload: { viewport },
        })
      );
    }
  }, [canvasID, userID]);

  const logHistoryAction = useCallback((actionType: string, payload: Record<string, unknown>) => {
    void appendHistoryAction(
      makeHistoryAction({
        canvasId: canvasID,
        userId: userID,
        actionType,
        payload,
      })
    );
  }, [canvasID, userID]);

  const appendNodeSnapshotToLedger = useCallback((node: Node<any>) => {
    seenNodeIdsRef.current.add(node.id);
    void appendNodeLedgerRecord(
      makeNodeLedgerUpsert({
        canvasId: canvasID,
        node,
      })
    );
  }, [canvasID]);

  const appendNodeTombstoneToLedger = useCallback((nodeId: string) => {
    void appendNodeLedgerRecord(
      makeNodeLedgerTombstone({
        canvasId: canvasID,
        nodeId,
      })
    );
  }, [canvasID]);

  const logChunkEditAction = useCallback((args: { nodeId: string; chunkId: string; oldText: string; newText: string }) => {
    if (args.oldText === args.newText) return;
    logHistoryAction('chunk_text_edited', args);
  }, [logHistoryAction]);

  const canvasToObject = useCallback((): ReactFlowJsonObject => {
    //console.log("current nodes:" , nodes)
    return {
      nodes: nodes,
      edges: edges,
      viewport: currentViewport,
    };
  }, [nodes, edges, currentViewport]);



    
  const autoSaveCanvas = useCallback(
    debounce((canvasObject: { nodes: Node[]; edges: Edge[]; viewport: Viewport; }) => {
      if (loginStatus === "logged in") {
        saveCanvas(canvasObject);
      } else {
        quickSaveToBrowser(canvasObject);
      }
    }, 1000), // 1-second debounce
    [saveCanvas, quickSaveToBrowser, loginStatus]
  );


  const deleteNodeById = useCallback(
  (nodeId: string) => {
    setEdges((currentEdges) => currentEdges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
    setNodes((currentNodes) => currentNodes.filter((node) => node.id !== nodeId));
    logHistoryAction('node_deleted', { nodeId, mode: 'single_delete' });
    autoSaveCanvas(canvasToObject());
  },[logHistoryAction]);


  
  

  const mergeNodes = useCallback((nodeIds: string[]) => {
    if (nodeIds.length < 2) return;

    setNodes((currentNodes) => {
      const sourceNodes = currentNodes.filter(n =>
        nodeIds.includes(n.id) &&
        (n.type === 'text' || n.type === 'image' || n.type === 'textwithkeywords' || n.type === 'imagewithlookup')
      );
      if (sourceNodes.length < 2) return currentNodes;

      // Collapse each source node into exactly one chunk in the child.
      const collapsedChunks: Chunk[] = sourceNodes.map(node => {
        if (node.type === 'image' || node.type === 'imagewithlookup') {
          const d = node.data as ImageScrapData;
          const promptText = (d.prompt ?? '').trim();
          const fallbackText = (d.content ?? '').trim();
          const imageText = promptText || fallbackText || '[image note]';

          const imageLineage = d.parentNodeId && d.parentNodeId !== node.id
            ? [d.parentNodeId]
            : [];

          return {
            id: uuidv4(),
            text: imageText,
            originalText: imageText,
            parentNodeId: node.id,
            lineage: imageLineage,
          };
        }

        const d = node.data as TextScrapData;
        const color = d.nodeColor;

        const nodeChunks: Chunk[] = d.chunks && d.chunks.length > 0
          ? d.chunks
          : (() => {
              const text = d.words ? wordsToString(d.words) : (d.content ?? '');
              return [{ id: `legacy-${node.id}`, text, originalText: text, parentNodeId: node.id, lineage: [], sourceColor: color }];
            })();

        const text = nodeChunks
          .map(c => (c.text ?? '').trim())
          .filter(Boolean)
          .join(' ');

        const originalText = nodeChunks
          .map(c => (c.originalText ?? c.text ?? '').trim())
          .filter(Boolean)
          .join(' ');

        const lineage = Array.from(
          new Set(
            nodeChunks.flatMap(c => [
              ...(c.lineage ?? []),
              c.parentNodeId,
            ])
          )
        ).filter(ancestorId => ancestorId && ancestorId !== node.id);

        return {
          id: uuidv4(),
          text,
          originalText: originalText || text,
          parentNodeId: node.id,
          lineage,
          sourceColor: color,
          modified: nodeChunks.some(c => c.modified === true),
        };
      });

      const babyColor = pickNodeColor();

      const avgX = sourceNodes.reduce((a, n) => a + n.position.x, 0) / sourceNodes.length;
      const maxY = Math.max(...sourceNodes.map(n => n.position.y));

      const babyId = `text-${uuidv4()}`;
      const babyNode: Node<TextScrapData> = {
        id: babyId,
        type: 'text',
        position: { x: avgX, y: maxY + 220 },
        zIndex: 1000,
        data: {
          chunks: collapsedChunks,
          content: collapsedChunks.map(c => c.text).join(' '),
          provenance: 'user',
          nodeColor: babyColor,
        },
      };

      // Draw edges from each source to the baby
      setEdges(eds => [
        ...eds,
        ...sourceNodes.map(n => ({
          id: `edge-${n.id}-${babyId}`,
          source: n.id,
          target: babyId,
          type: 'default',
        })),
      ]);

      logHistoryAction('nodes_merged', {
        sourceNodeIds: sourceNodes.map(n => n.id),
        mergedNodeId: babyId,
        chunkCount: collapsedChunks.length,
      });

      return [...currentNodes, babyNode];
    });

    autoSaveCanvas(canvasToObject());
  }, [setEdges, autoSaveCanvas, canvasToObject, logHistoryAction]);

  const drawEdge = (parentNodeId: string, newNodeId: string, updatedNodes: AppNode[]) => {
    //console.log("Parent Node ID:", parentNodeId, "new node id: ", newNodeId);

    const parentNode = updatedNodes.find((node) => node.id === parentNodeId);
    const newNode = updatedNodes.find((node) => node.id === newNodeId);

    if (parentNode && newNode) {
      //console.log("Parent Node Content:", parentNode.data.content);
      //console.log("New Node Content:", newNode.data.content);

      const newEdge: Edge = {
        id: `edge-${parentNodeId}-${newNodeId}`,
        source: parentNodeId,
        target: newNodeId,
        type: 'default',
      };

      setEdges((eds) => addEdge(newEdge, eds));
      logHistoryAction('edge_created', {
        edgeId: newEdge.id,
        source: parentNodeId,
        target: newNodeId,
      });
    }
  };




  const handleOnNodesChange = useCallback(
    (changes: any) => {
      setNodes((nds) => applyNodeChanges(changes, nds));
    },
    [setNodes, quickSaveToBrowser, canvasToObject, userParam, canvasParam, loginStatus, canvasID, canvasName]
  );
  
  const handleOnEdgesChange = useCallback(
    (changes: any) => { //do not allow edge delete
      const filteredChanges = changes.filter((change: any) => change.type !== 'remove'); // Filter out removals
      setEdges((eds) => applyEdgeChanges(filteredChanges, eds));
    },
    [setEdges, quickSaveToBrowser, canvasToObject, userParam, canvasParam, loginStatus, canvasID, canvasName]
  );

  const onNodesDelete = useCallback(
    (deleted: any[]) => {
      let allCreatedEdges: Array<{ id: string; source: string; target: string }> = [];
      setEdges(
        deleted.reduce((acc, node) => {
          const incomers = getIncomers(node, nodes, edges);
          const outgoers = getOutgoers(node, nodes, edges);
          const connectedEdges = getConnectedEdges([node], edges);

          const remainingEdges = acc.filter(
            (edge: Edge<any>) => !connectedEdges.includes(edge),
          );

          const createdEdges = incomers.flatMap(({ id: source }) =>
            outgoers.map(({ id: target }) => ({
              id: `${source}->${target}`,
              source,
              target,
            })),
          );

          allCreatedEdges = [...allCreatedEdges, ...createdEdges];

          return [...remainingEdges, ...createdEdges];
        }, edges),
      );

      logHistoryAction('nodes_deleted_rewired', {
        deletedNodeIds: deleted.map((node) => node.id),
        rewiredEdges: allCreatedEdges,
      });

      setNodes((prevNodes) =>
        prevNodes.filter((node) => !deleted.some((delNode) => delNode.id === node.id))
      );

    },
    [nodes, edges, logHistoryAction],
  );


  useEffect(() => {
    if (!initializedLedgerRef.current) {
      initializedLedgerRef.current = true;
      nodes.forEach((node) => {
        seenNodeIdsRef.current.add(node.id);
      });
      return;
    }

    const currentIds = new Set(nodes.map((node) => node.id));

    nodes.forEach((node) => {
      if (!seenNodeIdsRef.current.has(node.id)) {
        seenNodeIdsRef.current.add(node.id);
        appendNodeSnapshotToLedger(node);
        logHistoryAction('node_created', {
          nodeId: node.id,
          nodeType: node.type,
          position: node.position,
          provenance: (node.data as Record<string, unknown>)?.provenance ?? 'manual',
          content: (node.data as Record<string, unknown>)?.content,
        });
      }
    });

    Array.from(seenNodeIdsRef.current).forEach((nodeId) => {
      if (!currentIds.has(nodeId)) {
        appendNodeTombstoneToLedger(nodeId);
        seenNodeIdsRef.current.delete(nodeId);
      }
    });
  }, [nodes, appendNodeSnapshotToLedger, appendNodeTombstoneToLedger, logHistoryAction]);



  useEffect(() => {
    autoSaveCanvas(canvasToObject());
  }, [nodes, edges, autoSaveCanvas, canvasToObject]);


  return (
    <NodeContext.Provider value={{ nodes, edges, currentViewport, setNodes, setEdges, drawEdge, mergeNodes, onNodesDelete, handleOnEdgesChange, handleOnNodesChange, canvasToObject, saveCurrentViewport, deleteNodeById, selectedChunk, setSelectedChunk, logChunkEditAction, appendNodeSnapshotToLedger }}>
      {children}
    </NodeContext.Provider>
  );
};

export const useNodeContext = () => {
  const context = useContext(NodeContext);
  if (!context) {
    throw new Error('useNodeContext must be used within a NodeProvider');
  }
  return context;
};
