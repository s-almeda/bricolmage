import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { TextWithKeywordsNode } from "./types";
import { wordsToString } from "../utils/utilityFunctions";

// Stub — will be redesigned as a scrap paper text node with chunk provenance
export const TextScrapNode = ({ data }: NodeProps<TextWithKeywordsNode>) => {
  const text = data.words ? wordsToString(data.words) : (data.content ?? "");
  return (
    <div style={{ background: "#f5f0e8", border: "1px solid #ccc", padding: 8, minWidth: 120, maxWidth: 240 }}>
      <Handle type="target" position={Position.Top} />
      <p style={{ fontSize: 13, margin: 0, whiteSpace: "pre-wrap" }}>{text || "[empty text scrap]"}</p>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};
