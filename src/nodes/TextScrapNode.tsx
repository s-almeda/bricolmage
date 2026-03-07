import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { TextWithKeywordsNode } from "./types";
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

const DRAG_SENSITIVITY = 0.6; // px of movement -> degrees of tilt
const MAX_DRAG_TILT = 8;      // cap tilt at ±8°

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

// Stub — will be redesigned as a scrap paper text node with chunk provenance
export const TextScrapNode = ({
  data,
  selected,
  dragging,
  positionAbsoluteX,
}: NodeProps<TextWithKeywordsNode>) => {
  const text = data.words ? wordsToString(data.words) : (data.content ?? "");

  // All randomness fixed on first render
  const isLined = useRef(Math.random() > 0.5);
  const texture = useRef(pick(isLined.current ? LINED_TEXTURES : UNLINED_TEXTURES));
  const bgPos = useRef(`${Math.floor(Math.random() * 100)}% ${Math.floor(Math.random() * 100)}%`);
  const askewAngle = useRef((Math.random() - 0.5) * 8); // -4 to +4 deg

  const [isAskew, setIsAskew] = useState(true);
  const [dragTilt, setDragTilt] = useState(0);
  const prevX = useRef(positionAbsoluteX);

  // Straighten on select
  useEffect(() => {
    if (selected) setIsAskew(false);
  }, [selected]);

  // Compute drag tilt from horizontal velocity
  useEffect(() => {
    if (dragging) {
      const dx = positionAbsoluteX - prevX.current;
      setDragTilt(clamp(dx * DRAG_SENSITIVITY, -MAX_DRAG_TILT, MAX_DRAG_TILT));
      prevX.current = positionAbsoluteX;
    } else {
      // Defer reset by one frame so the is-dragging class (which disables transition)
      // is removed first, letting the transition re-enable before the value changes.
      // This gives the ease-out spring-back instead of a hard snap.
      const id = requestAnimationFrame(() => setDragTilt(0));
      return () => cancelAnimationFrame(id);
    }
  }, [positionAbsoluteX, dragging]);

  // Total rotation: static askew angle + live drag tilt
  const totalRotation = (isAskew ? askewAngle.current : 0) + dragTilt;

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
      <Handle type="target" position={Position.Top} />
      <p className="scrap-text">{text || "[empty text scrap]"}</p>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};
