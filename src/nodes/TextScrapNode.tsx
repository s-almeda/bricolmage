import { Handle, Position, useReactFlow, NodeToolbar } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { AppNode, TextScrapData, Chunk } from "./types";
import { wordsToString } from "../utils/utilityFunctions";
import { Fragment, useState, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import { pickNodeColor } from "./palette";
import { Combine, Copy, Pencil, Search, Sparkles } from "lucide-react";
import { useNodeContext } from "../context/NodeContext";

const LINED_TEXTURES = [
  "/textures/lined_paper.jpeg",
  "/textures/lined_paper2.jpeg",
  "/textures/lined_canvas.jpeg",
];

const UNLINED_TEXTURES = [
  "/textures/bristol.jpeg",
  "/textures/cardstock.jpeg",
  "/textures/paper.jpeg",
  "/textures/rough-beige-paper.jpg",
];

const DRAG_SENSITIVITY = 0.6;
const MAX_DRAG_TILT = 8;
const FALLBACK_COLOR = "#c47c35";

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Toolbar icon button — overrides global button styles */
const ToolbarBtn = ({
  onClick,
  title,
  disabled,
  color,
  children,
}: {
  onClick?: () => void;
  title: string;
  disabled?: boolean;
  color?: string;
  children: React.ReactNode;
}) => (
  <button
    onClick={onClick}
    title={title}
    disabled={disabled}
    style={{
      background: "transparent",
      border: "none",
      padding: "5px 7px",
      cursor: disabled ? "default" : "pointer",
      color: color ?? "#6b5040",
      opacity: disabled ? 0.35 : 1,
      borderRadius: "5px",
      lineHeight: 1,
      display: "flex",
      alignItems: "center",
    }}
    onMouseEnter={e => {
      if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = "rgba(0,0,0,0.07)";
    }}
    onMouseLeave={e => {
      (e.currentTarget as HTMLButtonElement).style.background = "transparent";
    }}
  >
    {children}
  </button>
);

export const TextScrapNode = ({
  id,
  data,
  selected,
  dragging,
  positionAbsoluteX,
  positionAbsoluteY,
}: NodeProps<AppNode<TextScrapData>>) => {
  const { setEdges, addNodes, setNodes, getNodes, getNode, getIntersectingNodes } = useReactFlow();
  const { selectedChunk, setSelectedChunk, mergeNodes, logChunkEditAction, appendNodeSnapshotToLedger } = useNodeContext();

  // Derive chunks; fall back to legacy words/content for old saved canvases
  const legacyText = data.words ? wordsToString(data.words) : (data.content ?? "");
  const chunks: Chunk[] = data.chunks && data.chunks.length > 0
    ? data.chunks
    : [{ id: `legacy-${id}`, text: legacyText, originalText: legacyText, parentNodeId: id, lineage: [] }];

  // All randomness fixed on first render
  const isLined = useRef(Math.random() > 0.5);
  const texture = useRef(pick(isLined.current ? LINED_TEXTURES : UNLINED_TEXTURES));
  const bgPos = useRef(`${Math.floor(Math.random() * 100)}% ${Math.floor(Math.random() * 100)}%`);
  const askewAngle = useRef((Math.random() - 0.5) * 8);

  const [isAskew, setIsAskew] = useState(true);
  const [dragTilt, setDragTilt] = useState(0);
  const [hoveredChunkId, setHoveredChunkId] = useState<string | null>(null);
  const [editingChunkId, setEditingChunkId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const prevX = useRef(positionAbsoluteX);

  // Chunk selected in THIS node (derived from global state)
  const selectedChunkId = selectedChunk?.nodeId === id ? selectedChunk.chunkId : null;

  useEffect(() => {
    if (selected) {
      setIsAskew(false);
    } else {
      // If this node lost RF selection, clear global chunk selection if it belongs to us
      if (selectedChunk?.nodeId === id) setSelectedChunk(null);
      setEditingChunkId(null);
    }
  }, [selected]);

  useEffect(() => {
    if (dragging) {
      const dx = positionAbsoluteX - prevX.current;
      setDragTilt(clamp(dx * DRAG_SENSITIVITY, -MAX_DRAG_TILT, MAX_DRAG_TILT));
      prevX.current = positionAbsoluteX;
    } else {
      const rafId = requestAnimationFrame(() => setDragTilt(0));
      return () => cancelAnimationFrame(rafId);
    }
  }, [positionAbsoluteX, dragging]);

  const totalRotation = (isAskew ? askewAngle.current : 0) + dragTilt;

  // ── Chunk hover (edge highlight) ──────────────────────────────────────────

  const handleChunkEnter = (chunk: Chunk) => {
    if (chunk.parentNodeId === id) return;
    const color = chunk.sourceColor ?? FALLBACK_COLOR;
    setHoveredChunkId(chunk.id);
    setEdges(eds =>
      eds.map(e =>
        e.source === chunk.parentNodeId && e.target === id
          ? { ...e, style: { ...e.style, stroke: color, strokeWidth: 2.5 } }
          : e
      )
    );
  };

  const handleChunkLeave = (chunk: Chunk) => {
    if (chunk.parentNodeId === id) return;
    setHoveredChunkId(null);
    setEdges(eds =>
      eds.map(e =>
        e.source === chunk.parentNodeId && e.target === id
          ? { ...e, style: { ...e.style, stroke: undefined, strokeWidth: undefined } }
          : e
      )
    );
  };

  // ── Chunk inline editing ──────────────────────────────────────────────────

  const startEditChunk = (chunk: Chunk) => {
    setEditingChunkId(chunk.id);
    setEditText(chunk.text);
  };

  const confirmEditChunk = (chunkId: string) => {
    let editedNodeSnapshot: AppNode<TextScrapData> | null = null;

    setNodes(nds =>
      nds.map(n => {
        if (n.id !== id) return n;
        const d = n.data as TextScrapData;
        const existingChunk = d.chunks?.find(c => c.id === chunkId);

        if (!existingChunk) return n;

        const didChange = editText !== existingChunk.text;

        if (!didChange) return n;

        const nextModified = editText !== existingChunk.originalText;

        logChunkEditAction({
          nodeId: id,
          chunkId,
          oldText: existingChunk.text,
          newText: editText,
        });

        const nextNode = {
          ...n,
          data: {
            ...d,
            chunks: d.chunks?.map(c =>
              c.id === chunkId ? { ...c, text: editText, modified: nextModified } : c
            ),
          },
        };

        editedNodeSnapshot = nextNode as AppNode<TextScrapData>;

        return nextNode;
      })
    );

    if (editedNodeSnapshot) {
      appendNodeSnapshotToLedger(editedNodeSnapshot);
    }

    setEditingChunkId(null);
  };

  // ── Toolbar actions ───────────────────────────────────────────────────────

  /** Duplicate entire node — copies all chunks as-is (provenance intact, no new lineage). */
  const handleDuplicateNode = () => {
    const newId = `text-${uuidv4()}`;

    const sourceChunks: Chunk[] = chunks.length > 0
      ? chunks
      : [{ id: `legacy-${id}`, text: legacyText, originalText: legacyText, parentNodeId: id, lineage: [] }];

    const collapsedText = sourceChunks
      .map(c => (c.text ?? "").trim())
      .filter(Boolean)
      .join(" ");

    const collapsedOriginalText = sourceChunks
      .map(c => (c.originalText ?? c.text ?? "").trim())
      .filter(Boolean)
      .join(" ");

    const collapsedLineage = Array.from(
      new Set(
        sourceChunks.flatMap(c => [
          ...(c.lineage ?? []),
          c.parentNodeId,
        ])
      )
    ).filter(ancestorId => ancestorId && ancestorId !== id);

    const collapsedChunk: Chunk = {
      id: uuidv4(),
      text: collapsedText,
      originalText: collapsedOriginalText || collapsedText,
      parentNodeId: id,
      lineage: collapsedLineage,
      sourceColor: data.nodeColor,
      modified: sourceChunks.some(c => c.modified === true),
    };

    addNodes({
      id: newId,
      type: "text",
      zIndex: 1000,
      position: { x: positionAbsoluteX + 30, y: positionAbsoluteY + 30 },
      data: {
        ...data,
        chunks: [collapsedChunk],
        content: collapsedChunk.text,
        nodeColor: pickNodeColor(),
      } as TextScrapData,
    });

    setEdges(eds => [
      ...eds,
      {
        id: `edge-${id}-${newId}`,
        source: id,
        target: newId,
        type: "default",
      },
    ]);
  };

  /** Extract a single chunk into a new node (equivalent to drag-out). */
  const handleDuplicateChunk = (chunk: Chunk) => {
    const newChunk: Chunk = {
      ...chunk,
      id: uuidv4(),
      parentNodeId: id,
      lineage: chunk.parentNodeId === id
        ? chunk.lineage
        : [...chunk.lineage, chunk.parentNodeId],
    };
    addNodes({
      id: `text-${uuidv4()}`,
      type: "text",
      zIndex: 1000,
      position: { x: positionAbsoluteX + 30, y: positionAbsoluteY + 30 },
      data: {
        chunks: [newChunk],
        content: newChunk.text,
        provenance: data.provenance,
        nodeColor: pickNodeColor(),
      } as TextScrapData,
    });
  };

  // ── Select a chunk (global — deselects chunks in all other nodes) ──────────

  const selectChunk = (chunk: Chunk) => {
    const alreadySelected = selectedChunkId === chunk.id;
    setSelectedChunk(alreadySelected ? null : { nodeId: id, chunkId: chunk.id });
    setIsAskew(false);
    // Ensure this node is ReactFlow-selected so the NodeToolbar shows
    setNodes(nds => nds.map(n =>
      n.id === id ? { ...n, selected: true } : { ...n, selected: false }
    ));
  };

  // ── Derived toolbar state ─────────────────────────────────────────────────

  // Full Chunk object for the globally-selected chunk, if it lives in this node
  const activeChunk: Chunk | null = selectedChunkId
    ? chunks.find(c => c.id === selectedChunkId) ?? null
    : null;

  const getMergeNodeIds = (): string[] => {
    const allNodes = getNodes();
    const selectedTextNodeIds = allNodes
      .filter(n => n.type === "text" && n.selected)
      .map(n => n.id);

    const selectedCandidateIds = selectedTextNodeIds.filter(nodeId => nodeId !== id);

    const currentNode = getNode(id);
    const overlappingCandidateIds = currentNode
      ? getIntersectingNodes(currentNode)
          .filter(n => n.type === "text" && n.id !== id)
          .map(n => n.id)
      : [];

    const candidateIds = Array.from(new Set([...selectedCandidateIds, ...overlappingCandidateIds]));
    return candidateIds.length > 0 ? [id, ...candidateIds] : [];
  };

  const mergeNodeIds = activeChunk ? [] : getMergeNodeIds();
  const canMerge = mergeNodeIds.length >= 2;

  const handleMerge = () => {
    if (!canMerge) return;
    mergeNodes(mergeNodeIds);
    setSelectedChunk(null);
  };

  const toolbarColor = activeChunk
    ? (activeChunk.sourceColor ?? data.nodeColor ?? FALLBACK_COLOR)
    : "#6b5040"; // neutral warm brown for node-level toolbar

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <NodeToolbar isVisible={selected} position={Position.Top}>
        {activeChunk ? (
          /* Chunk-level toolbar */
          <div style={{
            display: "flex",
            gap: "2px",
            alignItems: "center",
            background: "rgba(255,255,255,0.92)",
            border: `1.5px solid ${toolbarColor}`,
            borderRadius: "8px",
            padding: "3px 5px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          }}>
            <ToolbarBtn title="Extract chunk to new note" color={toolbarColor} onClick={() => handleDuplicateChunk(activeChunk)}>
              <Copy size={16} />
            </ToolbarBtn>
            <ToolbarBtn title="Edit chunk" color={toolbarColor} onClick={() => startEditChunk(activeChunk)}>
              <Pencil size={16} />
            </ToolbarBtn>
          </div>
        ) : (
          /* Node-level toolbar */
          <div style={{
            display: "flex",
            gap: "2px",
            alignItems: "center",
            background: "#f5f0ea",
            border: "1.5px solid #c4a882",
            borderRadius: "8px",
            padding: "3px 5px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          }}>
            {canMerge && (
              <ToolbarBtn title={`Merge notes (${mergeNodeIds.length})`} onClick={handleMerge}>
                <Combine size={16} />
              </ToolbarBtn>
            )}
            <ToolbarBtn title="Duplicate note" onClick={handleDuplicateNode}>
              <Copy size={16} />
            </ToolbarBtn>
            <ToolbarBtn title="Edit (coming soon)" disabled>
              <Pencil size={16} />
            </ToolbarBtn>
            <ToolbarBtn title="Inspect (coming soon)" disabled>
              <Search size={16} />
            </ToolbarBtn>
            <ToolbarBtn title="Generate (coming soon)" disabled>
              <Sparkles size={16} />
            </ToolbarBtn>
          </div>
        )}
      </NodeToolbar>

      <div
        className={[
          "scrap-paper",
          isLined.current ? "lined" : "unlined",
          isAskew ? "askew" : "",
          dragging ? "is-dragging" : "",
        ].filter(Boolean).join(" ")}
        style={{
          "--texture-url": `url('${texture.current}')`,
          "--bg-pos": bgPos.current,
          transform: `rotate(${totalRotation}deg)`,
        } as React.CSSProperties}
        onClick={() => { setIsAskew(false); if (selectedChunk?.nodeId === id) setSelectedChunk(null); }}
      >
        <Handle type="target" position={Position.Top} className="scrap-handle" />
        <p className="scrap-text">
          {chunks.map((chunk, i) => {
            const isForeign = chunk.parentNodeId !== id;
            const color = chunk.sourceColor ?? FALLBACK_COLOR;
            const isChunkSelected = selectedChunkId === chunk.id;
            const isEditing = editingChunkId === chunk.id;
            const isEdited = chunk.modified === true;
            const isParentHighlighted = isChunkSelected || (isForeign && hoveredChunkId === chunk.id);
            const isDimmedByChunkSelection = selectedChunkId !== null && !isChunkSelected;
            const isDimmed = (editingChunkId !== null && !isEditing) || isDimmedByChunkSelection;

            if (isEditing) {
              return (
                <Fragment key={chunk.id}>
                  <span
                    style={{
                      display: "inline",
                    }}
                  >
                    <textarea
                      value={editText}
                      onChange={e => setEditText(e.target.value)}
                      onBlur={() => confirmEditChunk(chunk.id)}
                      onKeyDown={e => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          confirmEditChunk(chunk.id);
                        }
                        if (e.key === "Escape") setEditingChunkId(null);
                      }}
                      autoFocus
                      style={{
                        background: "transparent",
                        border: "none",
                        resize: "none",
                        padding: 0,
                        margin: 0,
                        width: "100%",
                        minWidth: "60px",
                        outline: "none",
                        fontFamily: "inherit",
                        fontSize: "inherit",
                        lineHeight: "inherit",
                        color: "inherit",
                        display: "inline",
                        verticalAlign: "baseline",
                      }}
                    />
                  </span>
                  {i < chunks.length - 1 ? " " : ""}
                </Fragment>
              );
            }

            return (
              <Fragment key={chunk.id}>
                <span
                  className={["chunk", isForeign ? "chunk--foreign" : "", isEdited ? "chunk--edited" : ""].filter(Boolean).join(" ")}
                  style={{
                    transition: "opacity 0.15s ease, color 0.15s ease",
                    opacity: isDimmed ? 0.35 : 1,
                    ...(isChunkSelected ? { color: "#1f1f1f" } : {}),
                    ...(isParentHighlighted
                      ? {
                          outline: `1px solid ${hexToRgba(color, 0.6)}`,
                          ...(isEdited
                            ? { boxShadow: `inset 0 0 0 999px ${hexToRgba(color, 0.12)}` }
                            : { backgroundColor: hexToRgba(color, 0.22) }),
                        }
                      : {}),
                  }}
                  onMouseEnter={() => handleChunkEnter(chunk)}
                  onMouseLeave={() => handleChunkLeave(chunk)}
                  onClick={e => {
                    e.stopPropagation();
                    selectChunk(chunk);
                  }}
                  onDoubleClick={e => {
                    e.stopPropagation();
                    startEditChunk(chunk);
                    setNodes(nds => nds.map(n => n.id === id ? { ...n, selected: true } : n));
                  }}
                >
                  {chunk.text}
                </span>
                {i < chunks.length - 1 ? " " : ""}
              </Fragment>
            );
          })}
          {chunks.length === 0 && <span className="chunk">[empty text scrap]</span>}
        </p>
        <Handle type="source" position={Position.Bottom} className="scrap-handle" />
      </div>
    </>
  );
};
