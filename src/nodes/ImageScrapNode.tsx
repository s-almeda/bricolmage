import { Handle, NodeToolbar, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { AppNode, ImageScrapData } from "./types";
import { useEffect, useRef, useState } from "react";
import { Combine, Copy, Pencil, Search, Sparkles } from "lucide-react";

const DRAG_SENSITIVITY = 0.6;
const MAX_DRAG_TILT = 8;

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

const ToolbarBtn = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <button
    title={title}
    disabled
    style={{
      background: "transparent",
      border: "none",
      padding: "5px 7px",
      cursor: "default",
      color: "#6b5040",
      opacity: 0.35,
      borderRadius: "5px",
      lineHeight: 1,
      display: "flex",
      alignItems: "center",
    }}
  >
    {children}
  </button>
);

export const ImageScrapNode = ({
  data,
  selected,
  dragging,
  positionAbsoluteX,
}: NodeProps<AppNode<ImageScrapData>>) => {
  const [isAskew, setIsAskew] = useState(true);
  const [dragTilt, setDragTilt] = useState(0);
  const askewAngle = useRef((Math.random() - 0.5) * 8);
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
          <ToolbarBtn title="Merge (coming soon)">
            <Combine size={16} />
          </ToolbarBtn>
          <ToolbarBtn title="Duplicate (coming soon)">
            <Copy size={16} />
          </ToolbarBtn>
          <ToolbarBtn title="Edit (coming soon)">
            <Pencil size={16} />
          </ToolbarBtn>
          <ToolbarBtn title="Inspect (coming soon)">
            <Search size={16} />
          </ToolbarBtn>
          <ToolbarBtn title="Generate (coming soon)">
            <Sparkles size={16} />
          </ToolbarBtn>
        </div>
      </NodeToolbar>

      <div
        className={[
          "image-scrap-paper",
          "drag-handle__invisible",
          isAskew ? "askew" : "",
          dragging ? "is-dragging" : "",
        ].filter(Boolean).join(" ")}
        style={{
          transform: `rotate(${totalRotation}deg)`,
        }}
        onClick={() => setIsAskew(false)}
      >
        <Handle type="target" position={Position.Top} className="scrap-handle" />
      {data.content ? (
        <img
          src={data.content}
          alt={data.prompt ?? ""}
          className="image-scrap-content"
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
        />
      ) : (
        <div className="image-scrap-placeholder">[image scrap]</div>
      )}
        <Handle type="source" position={Position.Bottom} className="scrap-handle" />
      </div>
    </>
  );
};
