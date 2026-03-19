import type { Node, ReactFlowJsonObject } from "@xyflow/react";

export type HistoryActionType =
  | "node_created"
  | "node_deleted"
  | "nodes_merged"
  | "edge_created"
  | "nodes_deleted_rewired"
  | "chunk_text_edited"
  | "viewport_changed"
  | "image_generated"
  | "text_generated"
  | "custom";

export type HistoryActionEvent = {
  eventId: string;
  canvasId: string;
  userId: string | null;
  actionType: HistoryActionType | string;
  timestamp: string;
  payload: Record<string, unknown>;
};

export type NodeLedgerRecord = {
  recordId: string;
  canvasId: string;
  nodeId: string;
  timestamp: string;
  kind: "upsert" | "tombstone";
  snapshot?: Node;
};

export type HistoryCheckpointRecord = {
  checkpointId: string;
  canvasId: string;
  timestamp: string;
  snapshot: ReactFlowJsonObject;
};

export type HistoryBundle = {
  schemaVersion: 1;
  exportedAt: string;
  canvasId: string;
  actions: HistoryActionEvent[];
  nodeLedger: NodeLedgerRecord[];
  checkpoints: HistoryCheckpointRecord[];
};
