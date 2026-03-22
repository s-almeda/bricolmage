import { Handle, Position, useReactFlow, NodeToolbar } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { AppNode, TextScrapData, Chunk } from "./types";
import { wordsToString } from "../utils/utilityFunctions";
import { Fragment, useState, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import { pickNodeColor } from "./palette";
import { Combine, Copy, GripVertical, Pencil, Search, Sparkles, X } from "lucide-react";
import { useNodeContext } from "../context/NodeContext";
import { useDnD } from "../context/DnDContext";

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

const MERGEABLE_NODE_TYPES = new Set(["text", "image", "textwithkeywords", "imagewithlookup"]);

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
  const { setEdges, addNodes, setNodes, getNodes, getNode, getIntersectingNodes, screenToFlowPosition, fitView, getViewport } = useReactFlow();
  const { selectedChunk, setSelectedChunk, mergeNodes, logChunkEditAction, appendNodeSnapshotToLedger } = useNodeContext();
  const { setDraggableType } = useDnD();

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

  // Edit mode state
  const [isEditMode, setIsEditMode] = useState(false);
  const [dragSourceIndex, setDragSourceIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const prevX = useRef(positionAbsoluteX);
  const preEditTextRef = useRef<string>("");

  // "ref of latest" pattern — lets useEffect always call the fresh exit logic
  // without stale closure issues
  const exitEditModeRef = useRef<() => void>(() => {});
  exitEditModeRef.current = () => {
    if (isEditMode) {
      const latestNode = getNode(id);
      const allChunks = (latestNode?.data as TextScrapData)?.chunks ?? [];
      // Discard empty chunks on exit
      const filteredChunks = allChunks.filter(c => c.text.trim());
      if (filteredChunks.length !== allChunks.length) {
        setNodes(nds => nds.map(n => {
          if (n.id !== id) return n;
          const d = n.data as TextScrapData;
          return { ...n, data: { ...d, chunks: filteredChunks } };
        }));
      }
      const afterText = filteredChunks.map(c => c.text).join(" ");
      logChunkEditAction({ nodeId: id, chunkId: "node", oldText: preEditTextRef.current, newText: afterText });
      if (latestNode && afterText !== preEditTextRef.current) {
        appendNodeSnapshotToLedger(latestNode);
      }
      preEditTextRef.current = "";
    }
    setIsEditMode(false);
    setEditingChunkId(null);
  };

  const enterEditMode = () => {
    preEditTextRef.current = chunks.map(c => c.text).join(" ");
    setIsEditMode(true);
    setIsAskew(false);
  };

  const exitEditMode = () => exitEditModeRef.current();

  useEffect(() => {
    if (selected) {
      setIsAskew(false);
    } else {
      if (selectedChunk?.nodeId === id) setSelectedChunk(null);
      exitEditModeRef.current();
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
    setEdges(eds =>
      eds.map(e =>
        e.source === chunk.parentNodeId && e.target === id
          ? { ...e, style: { ...e.style, stroke: undefined, strokeWidth: undefined } }
          : e
      )
    );
  };

  // ── Chunk inline editing (only in edit mode) ──────────────────────────────

  const startEditChunk = (chunk: Chunk) => {
    setEditingChunkId(chunk.id);
    setEditText(chunk.text);
  };

  const confirmEditChunk = (chunkId: string) => {
    setNodes(nds =>
      nds.map(n => {
        if (n.id !== id) return n;
        const d = n.data as TextScrapData;
        const existingChunk = d.chunks?.find(c => c.id === chunkId);
        if (!existingChunk || editText === existingChunk.text) return n;
        const nextModified = editText !== existingChunk.originalText;
        return {
          ...n,
          data: {
            ...d,
            chunks: d.chunks?.map(c =>
              c.id === chunkId ? { ...c, text: editText, modified: nextModified } : c
            ),
          },
        };
      })
    );
    setEditingChunkId(null);
  };

  // ── Delete chunk ──────────────────────────────────────────────────────────

  const deleteChunk = (chunkId: string) => {
    setNodes(nds =>
      nds.map(n => {
        if (n.id !== id) return n;
        const d = n.data as TextScrapData;
        return { ...n, data: { ...d, chunks: d.chunks?.filter(c => c.id !== chunkId) ?? [] } };
      })
    );
    if (hoveredChunkId === chunkId) setHoveredChunkId(null);
    if (editingChunkId === chunkId) setEditingChunkId(null);
    if (selectedChunk?.chunkId === chunkId) setSelectedChunk(null);
  };

  // ── Add new chunk (pill "add chunk" button) ───────────────────────────────

  const addNewChunk = () => {
    const newChunk: Chunk = {
      id: uuidv4(),
      text: "",
      originalText: "",
      parentNodeId: id,
      lineage: [],
    };
    setNodes(nds =>
      nds.map(n => {
        if (n.id !== id) return n;
        const d = n.data as TextScrapData;
        return { ...n, data: { ...d, chunks: [...(d.chunks ?? []), newChunk] } };
      })
    );
    setEditingChunkId(newChunk.id);
    setEditText("");
  };

  // ── Chunk drag reorder + drag-out-to-copy ────────────────────────────────

  const handleChunkDragStart = (e: React.DragEvent, index: number) => {
    if (!isEditMode) { e.preventDefault(); return; }
    e.stopPropagation(); // prevent ReactFlow from grabbing the node drag
    setDraggableType(""); // prevent canvas onDrop from creating a stale node
    setDragSourceIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const handleChunkDragOver = (e: React.DragEvent, index: number) => {
    if (!isEditMode) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    // Top half → insert before index, bottom half → insert after index
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const insertIndex = e.clientY < rect.top + rect.height / 2 ? index : index + 1;
    if (dragOverIndex !== insertIndex) setDragOverIndex(insertIndex);
  };

  const handleChunkDrop = (e: React.DragEvent, _dropIndex: number) => {
    if (!isEditMode) return;
    e.preventDefault();
    e.stopPropagation();
    const src = dragSourceIndex;
    const insertAt = dragOverIndex; // already the correct insert-before index
    setDragSourceIndex(null); // mark as handled — prevents extract on dragEnd
    setDragOverIndex(null);
    if (src === null || insertAt === null) return;
    // Adjust insert position for the removal of src
    const adjustedInsert = insertAt > src ? insertAt - 1 : insertAt;
    if (src === adjustedInsert) return;
    setNodes(nds =>
      nds.map(n => {
        if (n.id !== id) return n;
        const d = n.data as TextScrapData;
        const arr = [...(d.chunks ?? [])];
        const [moved] = arr.splice(src, 1);
        arr.splice(adjustedInsert, 0, moved);
        return { ...n, data: { ...d, chunks: arr } };
      })
    );
  };

  const handleChunkDragEnd = (e: React.DragEvent, chunkIndex: number) => {
    const src = dragSourceIndex;
    setDragSourceIndex(null);
    setDragOverIndex(null);
    if (src !== null) {
      // dragSourceIndex still set → was not dropped on an in-node target
      // → copy to new child node at the actual drop position
      const dropPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      extractChunkToNewNode(chunks[chunkIndex], dropPos);
    }
  };

  const extractChunkToNewNode = (chunk: Chunk, dropPosition?: { x: number; y: number }) => {
    const newNodeId = `text-${uuidv4()}`;
    const newChunk: Chunk = {
      ...chunk,
      id: uuidv4(),
      parentNodeId: id,
      lineage: chunk.parentNodeId === id
        ? (chunk.lineage ?? [])
        : [...(chunk.lineage ?? []), chunk.parentNodeId],
      sourceColor: data.nodeColor,
    };

    addNodes({
      id: newNodeId,
      type: "text",
      zIndex: 1000,
      position: dropPosition ?? { x: positionAbsoluteX + 60, y: positionAbsoluteY + 80 },
      data: {
        chunks: [newChunk],
        content: newChunk.text,
        provenance: data.provenance,
        nodeColor: pickNodeColor(),
      } as TextScrapData,
    });

    setEdges(eds => [
      ...eds,
      { id: `edge-${id}-${newNodeId}`, source: id, target: newNodeId, type: "default" },
    ]);

    exitEditMode();
  };

  // ── Toolbar actions ───────────────────────────────────────────────────────

  /** Duplicate entire node — collapses all chunks into one, preserves lineage. */
  const handleDuplicateNode = () => {
    const newId = `text-${uuidv4()}`;

    const sourceChunks: Chunk[] = chunks.length > 0
      ? chunks
      : [{ id: `legacy-${id}`, text: legacyText, originalText: legacyText, parentNodeId: id, lineage: [] }];

    const collapsedText = sourceChunks.map(c => (c.text ?? "").trim()).filter(Boolean).join(" ");
    const collapsedOriginalText = sourceChunks.map(c => (c.originalText ?? c.text ?? "").trim()).filter(Boolean).join(" ");
    const collapsedLineage = Array.from(
      new Set(sourceChunks.flatMap(c => [...(c.lineage ?? []), c.parentNodeId]))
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
      { id: `edge-${id}-${newId}`, source: id, target: newId, type: "default" },
    ]);
  };

  // ── Derived toolbar state ─────────────────────────────────────────────────

  const getMergeNodeIds = (): string[] => {
    const allNodes = getNodes();
    const selectedCandidateIds = allNodes
      .filter(n => MERGEABLE_NODE_TYPES.has(String(n.type)) && n.selected && n.id !== id)
      .map(n => n.id);

    const currentNode = getNode(id);
    const overlappingCandidateIds = currentNode
      ? getIntersectingNodes(currentNode)
          .filter(n => MERGEABLE_NODE_TYPES.has(String(n.type)) && n.id !== id)
          .map(n => n.id)
      : [];

    const candidateIds = Array.from(new Set([...selectedCandidateIds, ...overlappingCandidateIds]));
    return candidateIds.length > 0 ? [id, ...candidateIds] : [];
  };

  const mergeNodeIds = getMergeNodeIds();
  const canMerge = mergeNodeIds.length >= 2;

  const handleMerge = () => {
    if (!canMerge) return;
    mergeNodes(mergeNodeIds);
    setSelectedChunk(null);
  };

  const handleGenerateFromToolbar = () => {
    const prompt = chunks.map(c => (c.text ?? "").trim()).filter(Boolean).join(" ").trim();
    const finalPrompt = prompt || (data.content ?? "").trim();
    if (!finalPrompt) return;
    window.dispatchEvent(new CustomEvent("bricolmage:generate-from-node", {
      detail: { nodeId: id, prompt: finalPrompt },
    }));
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <NodeToolbar isVisible={selected} position={Position.Top}>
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
          <ToolbarBtn
            title={isEditMode ? "Exit edit mode" : "Edit note"}
            onClick={() => isEditMode ? exitEditMode() : enterEditMode()}
            color={isEditMode ? "#2d7a2d" : undefined}
          >
            <Pencil size={16} />
          </ToolbarBtn>
          <ToolbarBtn title="Inspect (coming soon)" disabled>
            <Search size={16} />
          </ToolbarBtn>
          <ToolbarBtn title="Generate image from note" onClick={handleGenerateFromToolbar}>
            <Sparkles size={16} />
          </ToolbarBtn>
        </div>
      </NodeToolbar>

      <div
        className={[
          "scrap-paper",
          isLined.current ? "lined" : "unlined",
          isAskew ? "askew" : "",
          dragging ? "is-dragging" : "",
          isEditMode ? "edit-mode" : "",
          isEditMode ? "nodrag" : "",
        ].filter(Boolean).join(" ")}
        style={{
          "--texture-url": `url('${texture.current}')`,
          "--bg-pos": bgPos.current,
          transform: `rotate(${totalRotation}deg)`,
        } as React.CSSProperties}
        onClick={() => { setIsAskew(false); }}
        onDoubleClick={e => {
          if (e.target === e.currentTarget) enterEditMode();
        }}
      >
        <Handle type="target" position={Position.Top} className="scrap-handle" />

        {isEditMode ? (
          /* ── Pill list (edit mode) ─────────────────────────────────────── */
          <>
            <div className="chunk-pill-list">
              {chunks.map((chunk, i) => {
                const isForeign = chunk.parentNodeId !== id;
                const isEditing = editingChunkId === chunk.id;
                // dragOverIndex is an insert-before index: show line above pill i when dragOverIndex === i
                const isDragOver = dragOverIndex === i;
                const isDragging = dragSourceIndex === i;
                const baseColor = chunk.sourceColor ?? data.nodeColor ?? FALLBACK_COLOR;
                const bgAlpha = isForeign ? 0.18 : 0.09;

                return (
                  <div
                    key={chunk.id}
                    className={[
                      "chunk-pill",
                      isDragOver ? "chunk-pill--drag-over" : "",
                      isDragging ? "chunk-pill--dragging" : "",
                    ].filter(Boolean).join(" ")}
                    style={{ backgroundColor: hexToRgba(baseColor, bgAlpha) }}
                    tabIndex={0}
                    draggable={!isEditing}
                    onDragStart={e => handleChunkDragStart(e, i)}
                    onDragOver={e => handleChunkDragOver(e, i)}
                    onDrop={e => handleChunkDrop(e, i)}
                    onDragEnd={e => handleChunkDragEnd(e, i)}
                    onKeyDown={e => {
                      if (!isEditing && (e.key === "Backspace" || e.key === "Delete")) {
                        e.preventDefault();
                        deleteChunk(chunk.id);
                      }
                    }}
                  >
                    <span className="chunk-pill-grip" title="Drag to reorder or drop outside to copy">
                      <GripVertical size={11} />
                    </span>
                    {isEditing ? (
                      <textarea
                        className="chunk-pill-textarea"
                        value={editText}
                        autoFocus
                        onChange={e => setEditText(e.target.value)}
                        onBlur={() => confirmEditChunk(chunk.id)}
                        onKeyDown={e => {
                          e.stopPropagation();
                          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); confirmEditChunk(chunk.id); }
                          if (e.key === "Escape") setEditingChunkId(null);
                        }}
                      />
                    ) : (
                      <span
                        className="chunk-pill-text"
                        onDoubleClick={e => { e.stopPropagation(); startEditChunk(chunk); }}
                      >
                        {chunk.text || <em style={{ color: "#aaa", fontStyle: "italic" }}>empty</em>}
                      </span>
                    )}
                    <span
                      role="button"
                      className="chunk-pill-delete"
                      title="Delete chunk"
                      onMouseDown={e => { e.preventDefault(); e.stopPropagation(); deleteChunk(chunk.id); }}
                    >
                      <X size={10} />
                    </span>
                  </div>
                );
              })}
              {chunks.length === 0 && (
                <div className="chunk-pill" style={{ color: "#aaa", fontSize: 11 }}>no chunks</div>
              )}
              {/* Terminal drop zone — catches "insert at end" drags */}
              <div
                className={dragOverIndex === chunks.length ? "chunk-pill-drop-end" : undefined}
                style={{ height: 6 }}
                onDragOver={e => {
                  if (!isEditMode) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (dragOverIndex !== chunks.length) setDragOverIndex(chunks.length);
                }}
                onDrop={e => handleChunkDrop(e, chunks.length - 1)}
              />
            </div>
            <div className="edit-mode-footer">
              <button
                className="chunk-pill-add"
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
                onClick={addNewChunk}
              >
                + add text
              </button>
              <button
                className="edit-mode-save-btn"
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
                onClick={exitEditMode}
              >
                Done
              </button>
            </div>
          </>
        ) : (
          /* ── Inline text (normal mode) ─────────────────────────────────── */
          <p className="scrap-text">
            {chunks.map((chunk, i) => {
              const isForeign = chunk.parentNodeId !== id;
              const isHovered = hoveredChunkId === chunk.id;
              const baseColor = chunk.sourceColor ?? data.nodeColor ?? FALLBACK_COLOR;
              const baseAlpha = isForeign ? 0.13 : 0.07;
              const bgAlpha = isHovered ? 0.28 : baseAlpha;

              return (
                <Fragment key={chunk.id}>
                  <span
                    className={["chunk", isForeign ? "chunk--foreign" : "", chunk.modified ? "chunk--edited" : ""].filter(Boolean).join(" ")}
                    style={{ backgroundColor: hexToRgba(baseColor, bgAlpha), transition: "background-color 0.15s ease", cursor: isForeign ? "pointer" : "default" }}
                    onMouseEnter={() => { setHoveredChunkId(chunk.id); handleChunkEnter(chunk); }}
                    onMouseLeave={() => { setHoveredChunkId(null); handleChunkLeave(chunk); }}
                    onClick={e => {
                      if (!isForeign) return;
                      e.stopPropagation();
                      const parentNode = getNode(chunk.parentNodeId);
                      if (!parentNode) return;
                      setNodes(nds => nds.map(n => ({ ...n, selected: n.id === chunk.parentNodeId })));
                      fitView({ nodes: [{ id: chunk.parentNodeId }], duration: 400, padding: 0.5, maxZoom: getViewport().zoom });
                    }}
                  >
                    {chunk.text}
                  </span>
                  {i < chunks.length - 1 ? "\u00A0" : ""}
                </Fragment>
              );
            })}
            {chunks.length === 0 && <span className="chunk">[empty text scrap]</span>}
          </p>
        )}

        <Handle type="source" position={Position.Bottom} className="scrap-handle" />
      </div>
    </>
  );
};
