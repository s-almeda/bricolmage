import type { NodeTypes } from "@xyflow/react";

import { ImageScrapNode } from "./ImageScrapNode";
import { TextScrapNode } from "./TextScrapNode";
import { LoadingNode } from "./LoadingNode";

import type { TextScrapData } from "./types";
export { SCRAP_PALETTE, pickNodeColor } from "./palette";

// Placeholder ID for the default node's single chunk — real nodes get a uuidv4
const DEFAULT_NODE_ID = "default-text-node";

export const defaultTextScrapData: TextScrapData = {
  chunks: [{
    id: "default-chunk",
    text: "your text here. click to edit.",
    originalText: "your text here. click to edit.",
    parentNodeId: DEFAULT_NODE_ID,
    lineage: [],
  }],
  provenance: "user",
};

/** @deprecated use defaultTextScrapData */
export const defaultTextWithKeywordsNodeData = defaultTextScrapData;

export const nodeTypes: NodeTypes = {
  default: LoadingNode,
  image: ImageScrapNode,
  text: TextScrapNode,
  imagewithlookup: ImageScrapNode,
  textwithkeywords: TextScrapNode,
};
