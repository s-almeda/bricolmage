import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import type { ImageWithLookupNode } from "./types";

// Stub — will be redesigned as a scrap paper image node
export const ImageScrapNode = ({ data }: NodeProps<ImageWithLookupNode>) => {
  return (
    <div style={{ background: "#f5f0e8", border: "1px solid #ccc", padding: 8, minWidth: 120, minHeight: 80 }}>
      <Handle type="target" position={Position.Top} />
      {data.content ? (
        <img src={data.content} alt={data.prompt ?? ""} style={{ maxWidth: 200, maxHeight: 200, display: "block" }} />
      ) : (
        <div style={{ color: "#999", fontSize: 12 }}>[image scrap]</div>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};
