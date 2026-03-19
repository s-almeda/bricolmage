import { Handle, NodeResizer, NodeToolbar, Position, useReactFlow } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { AppNode, ImageScrapData } from "./types";
import { useEffect, useRef, useState } from "react";
import { Combine, Copy, Pencil, Search, Sparkles } from "lucide-react";
import { useNodeContext } from "../context/NodeContext";

const DRAG_SENSITIVITY = 0.6;
const MAX_DRAG_TILT = 8;
const DEFAULT_IMAGE_WIDTH = 180;
const DEFAULT_IMAGE_HEIGHT = 180;
const MIN_IMAGE_WIDTH = 120;
const MIN_IMAGE_HEIGHT = 120;
const MAX_IMAGE_WIDTH = 420;
const MAX_IMAGE_HEIGHT = 420;
const MERGEABLE_NODE_TYPES = new Set(["text", "image", "textwithkeywords", "imagewithlookup"]);

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

const ToolbarBtn = ({
  onClick,
  disabled,
  title,
  children,
}: {
  onClick?: () => void;
  disabled?: boolean;
  title: string;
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
      color: "#6b5040",
      opacity: disabled ? 0.35 : 1,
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
  id,
  data,
  selected,
  dragging,
  positionAbsoluteX,
}: NodeProps<AppNode<ImageScrapData>>) => {
  const { getNodes, getNode, getIntersectingNodes, setNodes } = useReactFlow();
  const { mergeNodes } = useNodeContext();
  const [isAskew, setIsAskew] = useState(true);
  const [dragTilt, setDragTilt] = useState(0);
  const askewAngle = useRef((Math.random() - 0.5) * 8);
  const prevX = useRef(positionAbsoluteX);

  const getMergeNodeIds = (): string[] => {
    const allNodes = getNodes();
    const selectedMergeableNodeIds = allNodes
      .filter(n => MERGEABLE_NODE_TYPES.has(String(n.type)) && n.selected)
      .map(n => n.id);

    const selectedCandidateIds = selectedMergeableNodeIds.filter(nodeId => nodeId !== id);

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
  };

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
  const nodeWidth = data.imageWidth ?? DEFAULT_IMAGE_WIDTH;
  const nodeHeight = data.imageHeight ?? DEFAULT_IMAGE_HEIGHT;

  const handleResizeEnd = (_event: unknown, params: { width: number; height: number }) => {
    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === id
          ? {
              ...node,
              data: {
                ...node.data,
                imageWidth: Math.round(params.width),
                imageHeight: Math.round(params.height),
              },
            }
          : node
      )
    );
  };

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
            <ToolbarBtn title={`Merge nodes (${mergeNodeIds.length})`} onClick={handleMerge}>
              <Combine size={16} />
            </ToolbarBtn>
          )}
          <ToolbarBtn title="Duplicate (coming soon)" disabled>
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
          width: `${nodeWidth}px`,
          height: `${nodeHeight}px`,
        }}
        onClick={() => setIsAskew(false)}
      >
        <NodeResizer
          isVisible={selected}
          minWidth={MIN_IMAGE_WIDTH}
          minHeight={MIN_IMAGE_HEIGHT}
          maxWidth={MAX_IMAGE_WIDTH}
          maxHeight={MAX_IMAGE_HEIGHT}
          onResizeEnd={handleResizeEnd}
          keepAspectRatio={false}
        />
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
