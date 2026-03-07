import { Handle, Position, useReactFlow } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { AppNode, TextScrapData, Chunk } from "./types";
import { wordsToString } from "../utils/utilityFunctions";
import { useState, useEffect, useRef } from "react";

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

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export const TextScrapNode = ({
  id,
  data,
  selected,
  dragging,
  positionAbsoluteX,
}: NodeProps<AppNode<TextScrapData>>) => {
  const { setEdges } = useReactFlow();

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
  const prevX = useRef(positionAbsoluteX);

  useEffect(() => {
    if (selected) setIsAskew(false);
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

  const handleChunkEnter = (chunk: Chunk) => {
    if (chunk.parentNodeId === id) return; // this node is the origin — no edge to trace
    setEdges(eds =>
      eds.map(e =>
        e.source === chunk.parentNodeId && e.target === id
          ? { ...e, className: "edge-highlighted" }
          : e
      )
    );
  };

  const handleChunkLeave = () => {
    setEdges(eds =>
      eds.map(e => e.className === "edge-highlighted" ? { ...e, className: "" } : e)
    );
  };

  return (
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
      onClick={() => setIsAskew(false)}
    >
      <Handle type="target" position={Position.Top} className="scrap-handle" />
      <p className="scrap-text">
        {chunks.map((chunk, i) => (
          <span
            key={chunk.id}
            className={[
              "chunk",
              chunk.parentNodeId !== id ? "chunk--foreign" : "",
            ].filter(Boolean).join(" ")}
            onMouseEnter={() => handleChunkEnter(chunk)}
            onMouseLeave={handleChunkLeave}
          >
            {chunk.text}{i < chunks.length - 1 ? " " : ""}
          </span>
        ))}
        {chunks.length === 0 && <span className="chunk">[empty text scrap]</span>}
      </p>
      <Handle type="source" position={Position.Bottom} className="scrap-handle" />
    </div>
  );
};
