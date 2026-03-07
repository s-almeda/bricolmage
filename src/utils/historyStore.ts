import type { Node, ReactFlowJsonObject } from "@xyflow/react";
import type {
  HistoryActionEvent,
  HistoryBundle,
  HistoryCheckpointRecord,
  NodeLedgerRecord,
} from "../context/historyTypes";

const DB_NAME = "BricolMageResearchHistory";
const DB_VERSION = 1;
const ACTIONS_STORE = "actions";
const NODE_LEDGER_STORE = "nodeLedger";
const CHECKPOINTS_STORE = "checkpoints";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase | null> {
  if (!isBrowser()) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(ACTIONS_STORE)) {
        const actionsStore = db.createObjectStore(ACTIONS_STORE, { keyPath: "eventId" });
        actionsStore.createIndex("by_canvas", "canvasId", { unique: false });
        actionsStore.createIndex("by_canvas_time", ["canvasId", "timestamp"], { unique: false });
      }

      if (!db.objectStoreNames.contains(NODE_LEDGER_STORE)) {
        const nodeLedgerStore = db.createObjectStore(NODE_LEDGER_STORE, { keyPath: "recordId" });
        nodeLedgerStore.createIndex("by_canvas", "canvasId", { unique: false });
        nodeLedgerStore.createIndex("by_canvas_node", ["canvasId", "nodeId"], { unique: false });
        nodeLedgerStore.createIndex("by_canvas_time", ["canvasId", "timestamp"], { unique: false });
      }

      if (!db.objectStoreNames.contains(CHECKPOINTS_STORE)) {
        const checkpointsStore = db.createObjectStore(CHECKPOINTS_STORE, { keyPath: "checkpointId" });
        checkpointsStore.createIndex("by_canvas", "canvasId", { unique: false });
        checkpointsStore.createIndex("by_canvas_time", ["canvasId", "timestamp"], { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function runStoreWrite<T extends object>(storeName: string, record: T): Promise<void> {
  return openDb().then(db => {
    if (!db) return;

    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      store.add(record);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
}

function runCanvasRead<T>(storeName: string, canvasId: string): Promise<T[]> {
  return openDb().then(db => {
    if (!db) return [];

    return new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const index = store.index("by_canvas");
      const request = index.getAll(canvasId);

      request.onsuccess = () => resolve((request.result as T[]) ?? []);
      request.onerror = () => reject(request.error);
    });
  });
}

export async function appendHistoryAction(event: HistoryActionEvent): Promise<void> {
  await runStoreWrite(ACTIONS_STORE, event);
}

export async function appendNodeLedgerRecord(record: NodeLedgerRecord): Promise<void> {
  await runStoreWrite(NODE_LEDGER_STORE, record);
}

export async function appendHistoryCheckpoint(record: HistoryCheckpointRecord): Promise<void> {
  await runStoreWrite(CHECKPOINTS_STORE, record);
}

export async function listHistoryActions(canvasId: string): Promise<HistoryActionEvent[]> {
  return runCanvasRead<HistoryActionEvent>(ACTIONS_STORE, canvasId);
}

export async function listNodeLedgerRecords(canvasId: string): Promise<NodeLedgerRecord[]> {
  return runCanvasRead<NodeLedgerRecord>(NODE_LEDGER_STORE, canvasId);
}

export async function listHistoryCheckpoints(canvasId: string): Promise<HistoryCheckpointRecord[]> {
  return runCanvasRead<HistoryCheckpointRecord>(CHECKPOINTS_STORE, canvasId);
}

export async function exportHistoryBundle(canvasId: string): Promise<HistoryBundle> {
  const [actions, nodeLedger, checkpoints] = await Promise.all([
    listHistoryActions(canvasId),
    listNodeLedgerRecords(canvasId),
    listHistoryCheckpoints(canvasId),
  ]);

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    canvasId,
    actions,
    nodeLedger,
    checkpoints,
  };
}

export async function importHistoryBundle(bundle: HistoryBundle): Promise<void> {
  if (bundle.schemaVersion !== 1) {
    throw new Error(`Unsupported history schema version: ${bundle.schemaVersion}`);
  }

  for (const action of bundle.actions) {
    try {
      await appendHistoryAction(action);
    } catch (error) {
      if ((error as DOMException)?.name !== "ConstraintError") throw error;
    }
  }

  for (const record of bundle.nodeLedger) {
    try {
      await appendNodeLedgerRecord(record);
    } catch (error) {
      if ((error as DOMException)?.name !== "ConstraintError") throw error;
    }
  }

  for (const checkpoint of bundle.checkpoints) {
    try {
      await appendHistoryCheckpoint(checkpoint);
    } catch (error) {
      if ((error as DOMException)?.name !== "ConstraintError") throw error;
    }
  }
}

export function makeHistoryAction(args: {
  canvasId: string;
  userId: string | null;
  actionType: string;
  payload: Record<string, unknown>;
}): HistoryActionEvent {
  return {
    eventId: crypto.randomUUID(),
    canvasId: args.canvasId,
    userId: args.userId,
    actionType: args.actionType,
    payload: args.payload,
    timestamp: new Date().toISOString(),
  };
}

export function makeNodeLedgerUpsert(args: {
  canvasId: string;
  node: Node;
}): NodeLedgerRecord {
  return {
    recordId: crypto.randomUUID(),
    canvasId: args.canvasId,
    nodeId: args.node.id,
    timestamp: new Date().toISOString(),
    kind: "upsert",
    snapshot: args.node,
  };
}

export function makeNodeLedgerTombstone(args: {
  canvasId: string;
  nodeId: string;
}): NodeLedgerRecord {
  return {
    recordId: crypto.randomUUID(),
    canvasId: args.canvasId,
    nodeId: args.nodeId,
    timestamp: new Date().toISOString(),
    kind: "tombstone",
  };
}

export function makeCheckpoint(args: {
  canvasId: string;
  snapshot: ReactFlowJsonObject;
}): HistoryCheckpointRecord {
  return {
    checkpointId: crypto.randomUUID(),
    canvasId: args.canvasId,
    timestamp: new Date().toISOString(),
    snapshot: args.snapshot,
  };
}
