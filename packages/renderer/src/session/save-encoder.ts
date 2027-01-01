// ------------------------------
// save-encoder.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Turns a model into file bytes for a save, either here or in a worker, so a save never blocks
 * the page (H1.6.5). The page sends each save in batches under one number; the worker replies once.
 */

import {
  encodeFolio,
  type BudgetModel,
  type CarriedModules,
  type CarriedParts,
  type Digest,
  type ModuleRegistry,
  type Transaction,
} from '@folio/core';

/** What a save encodes besides the model: what the session kept from the file it read. */
export interface SaveEncoding {
  readonly appVersion: string;
  readonly carried: CarriedParts;
  readonly carriedModules: CarriedModules;
}

/** Encodes a model for saving; rejects when it cannot. */
export type SaveEncoder = (model: BudgetModel, encoding: SaveEncoding) => Promise<Uint8Array>;

/** The kinds of message the page sends the worker. */
export const ENCODE_MESSAGE = { transactions: 'transactions', encode: 'encode' } as const;

/**
 * A message to the worker, plain data that is copied. A save is any number of `transactions`
 * messages and then one `encode`, whose model holds only the transactions not sent before it.
 */
export type EncodeRequest =
  | {
      readonly kind: typeof ENCODE_MESSAGE.transactions;
      readonly id: number;
      readonly transactions: readonly Transaction[];
    }
  | {
      readonly kind: typeof ENCODE_MESSAGE.encode;
      readonly id: number;
      readonly model: BudgetModel;
      readonly encoding: SaveEncoding;
    };

/** The worker's reply: the bytes, or that encoding failed. */
export type EncodeReply =
  | { readonly id: number; readonly bytes: Uint8Array }
  | { readonly id: number; readonly failed: true };

/** The part of a `Worker` the encoder uses, so tests can stand in for it. */
export interface EncodeWorker {
  postMessage(request: EncodeRequest): void;
  addEventListener(type: 'message', listener: (event: { data: EncodeReply }) => void): void;
  addEventListener(type: 'error' | 'messageerror', listener: () => void): void;
  terminate(): void;
}

/**
 * How many transactions one message copies. Copying 30,000 at once held the page for over 100 ms;
 * a batch this size takes a few.
 */
export const TRANSACTIONS_PER_MESSAGE = 2_000;

/** How long a save waits for the worker before it gives up on it (H1.6.5). */
export const WORKER_REPLY_LIMIT_MS = 60_000;

/**
 * Encode on the page's own thread: for hosts without workers, and inside the worker itself.
 * @param digest - The digest the file's checksums use.
 * @param registry - The modules the app registers.
 * @returns The encoder.
 */
export function inlineEncoder(digest: Digest, registry: ModuleRegistry): SaveEncoder {
  return (model, encoding) => encodeFolio(model, { digest, registry, ...encoding });
}

/**
 * Let the page handle what is waiting, such as a key press, before going on. It is a message, not a
 * timer: Chromium holds back a hidden window's timers, for up to a minute each.
 * @returns A promise that resolves in a later task.
 */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/**
 * Encode in a worker. Each request gets a number and waits for the reply with that number. A
 * worker that fails, sends a reply that cannot be read, or does not answer in time is given up:
 * every waiting save fails, and later saves encode with `fallback`, so saving never hangs. The
 * model never changes in place, so the batches of one save are of one moment.
 * @param worker - The worker, already started.
 * @param fallback - The encoder used once the worker is given up.
 * @param replyLimitMs - How long one request may wait for its reply.
 * @returns The encoder.
 */
export function workerEncoder(
  worker: EncodeWorker,
  fallback: SaveEncoder,
  replyLimitMs = WORKER_REPLY_LIMIT_MS,
): SaveEncoder {
  let nextId = 0;
  let dead = false;
  const waiting = new Map<
    number,
    {
      readonly resolve: (bytes: Uint8Array) => void;
      readonly reject: (error: Error) => void;
      readonly timer: ReturnType<typeof setTimeout>;
    }
  >();
  const giveUp = (): void => {
    dead = true;
    // A worker that hangs would keep a core busy; stop it.
    worker.terminate();
    for (const request of waiting.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('The save worker stopped'));
    }
    waiting.clear();
  };
  const sendAll = async (id: number, model: BudgetModel, encoding: SaveEncoding): Promise<void> => {
    let rest = model.transactions;
    while (rest.length > TRANSACTIONS_PER_MESSAGE && !dead) {
      const transactions = rest.slice(0, TRANSACTIONS_PER_MESSAGE);
      worker.postMessage({ kind: ENCODE_MESSAGE.transactions, id, transactions });
      rest = rest.slice(TRANSACTIONS_PER_MESSAGE);
      await nextTask();
    }
    if (!dead) {
      const request = { ...model, transactions: rest };
      worker.postMessage({ kind: ENCODE_MESSAGE.encode, id, model: request, encoding });
    }
  };
  const settle = (reply: EncodeReply): void => {
    const request = waiting.get(reply.id);
    if (request === undefined) {
      return;
    }
    waiting.delete(reply.id);
    clearTimeout(request.timer);
    if ('bytes' in reply) {
      request.resolve(reply.bytes);
    } else {
      request.reject(new Error('The save worker could not encode the budget'));
    }
  };
  const send = async (id: number, model: BudgetModel, encoding: SaveEncoding): Promise<void> => {
    try {
      await sendAll(id, model, encoding);
    } catch {
      // A message that cannot be copied fails this save at once; the worker itself is fine.
      settle({ id, failed: true });
    }
  };
  worker.addEventListener('message', (event) => {
    settle(event.data);
  });
  worker.addEventListener('error', giveUp);
  worker.addEventListener('messageerror', giveUp);
  return (model, encoding) => {
    if (dead) {
      return fallback(model, encoding);
    }
    return new Promise((resolve, reject) => {
      nextId += 1;
      waiting.set(nextId, { resolve, reject, timer: setTimeout(giveUp, replyLimitMs) });
      void send(nextId, model, encoding);
    });
  };
}

/**
 * Make the worker's side: it gathers a save's transactions and answers its `encode` message.
 * @param encode - The encoder that does the work.
 * @returns Takes each message; resolves to the reply to send, or null when more is to come.
 */
export function encodeAnswerer(
  encode: SaveEncoder,
): (request: EncodeRequest) => Promise<EncodeReply | null> {
  const gathered = new Map<number, Transaction[]>();
  return async (request) => {
    const { id } = request;
    const before = gathered.get(id) ?? [];
    if (request.kind === ENCODE_MESSAGE.transactions) {
      gathered.set(id, [...before, ...request.transactions]);
      return null;
    }
    gathered.delete(id);
    const transactions = [...before, ...request.model.transactions];
    try {
      return { id, bytes: await encode({ ...request.model, transactions }, request.encoding) };
    } catch {
      return { id, failed: true };
    }
  };
}
