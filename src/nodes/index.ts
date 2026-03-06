import type { NodeTypes } from "@xyflow/react";

import { ImageScrapNode } from "./ImageScrapNode";
import { TextScrapNode } from "./TextScrapNode";
import { LoadingNode } from "./LoadingNode";

import { TextWithKeywordsNodeData } from "./types";

export const defaultTextWithKeywordsNodeData: TextWithKeywordsNodeData = {
  words: [
    "your", "text", "here.", "click", "to", "edit.",
  ].map(value => ({ value })),
  intersections: [],
  similarTexts: [],
  provenance: "user",
  hasNoKeywords: true,
  hasNoSimilarTexts: true
};

export const nodeTypes: NodeTypes = {
  default: LoadingNode,
  image: ImageScrapNode,
  text: TextScrapNode,
  imagewithlookup: ImageScrapNode,
  textwithkeywords: TextScrapNode,
};
