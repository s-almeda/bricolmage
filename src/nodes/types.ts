import type { Node, NodeProps } from "@xyflow/react";

/** Base data shared by all custom nodes */
export type ScrapNodeData = {
  content?: string;
  className?: string;
  xOffset?: number;
  yOffset?: number;
};

/**
 * A Chunk is a piece of text with provenance — it knows which node it originally came from.
 * Merged nodes hold multiple chunks, one per source.
 */
export type Chunk = {
  id: string;
  text: string;           // current text (may be user-edited)
  originalText: string;   // snapshot at creation — never mutated
  parentNodeId: string;   // immediate source node (for edge highlighting)
  lineage: string[];      // full ancestor chain [oldest → ... → parentNodeId], append-only
  sourceColor?: string;   // hex color of the source node at time this chunk was created/merged
  modified?: boolean;     // true if text diverged from originalText
};

/** Text scrap node data */
export type TextScrapData = ScrapNodeData & {
  chunks?: Chunk[];
  nodeColor?: string;     // warm palette color assigned at creation, inherited by chunks on merge
  words?: Array<Word | Keyword>; // legacy format — kept for backward compat with saved canvases
  intersections?: Array<{ id: string; position: { x: number; y: number }; content: string; }>;
  provenance?: "history" | "user" | "ai";
  parentNodeId?: string;
};

/** Image scrap node data */
export type ImageScrapData = ScrapNodeData & {
  prompt?: string;
  imageWidth?: number;
  imageHeight?: number;
  intersections?: Array<{ id: string; position: { x: number; y: number }; content: string; }>;
  similarArtworks?: Artwork[];
  provenance?: "history" | "user" | "ai";
  parentNodeId?: string;
  lookUpOn?: boolean;
};

/** Generalized AppNode type */
export type AppNode<T extends ScrapNodeData = ScrapNodeData> = Node<T>;

/** Specialized node types */
export type LoadingNode = AppNode<ScrapNodeData>;
export type TextScrapNode = AppNode<TextScrapData>;
export type ImageScrapNode = AppNode<ImageScrapData>;

/** Node props for custom components */
export type AppNodeProps = NodeProps<AppNode>;

// ---------------------------------------------------------------------------
// Legacy aliases — kept so discarded_components still compile without changes
// ---------------------------------------------------------------------------
/** @deprecated use ScrapNodeData */
export type ArtifactorNodeData = ScrapNodeData;
/** @deprecated use TextScrapData */
export type TextWithKeywordsNodeData = TextScrapData;
/** @deprecated use ImageScrapData */
export type ImageWithLookupNodeData = ImageScrapData;
/** @deprecated use TextScrapNode */
export type TextWithKeywordsNode = TextScrapNode;
/** @deprecated use ImageScrapNode */
export type ImageWithLookupNode = ImageScrapNode;

/** Artwork & Keyword Types (legacy, kept for discarded components) */
export type Word = {
  value: string;
};

export type Keyword = Word & {
  entryId: string;
  databaseValue: string;
  images: string[];
  isArtist?: boolean;
  type: string;
  aliases?: string[];
  descriptions: Entry[];
  relatedKeywordIds: string[];
  relatedKeywordStrings: string[];
};

export type Entry = {
  source: string;
  description: string;
  [key: string]: any;
};

export interface Artwork {
  image_id: string;
  image_url: string;
  image_urls: Record<string, string>;
  filename: string;
  value: string;
  artist_names: string[];
  descriptions: Record<string, { date?: string; description?: string; [key: string]: any }>;
  relatedKeywordIds: string[];
  relatedKeywordStrings: string[];
  rights?: string;
  distance?: number;
}
