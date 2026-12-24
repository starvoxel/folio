// ------------------------------
// save-encoder.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Turns a model into file bytes for a save, either here or in a worker, so a save never blocks
 * the page (H1.6.5). The worker answers requests by number, one reply each.
 */

import {
  encodeFolio,
  type BudgetModel,
  type CarriedModules,
  type CarriedParts,
  type Digest,
} from '@folio/core';

/** What a save encodes besides the model: what the session kept from the file it read. */
export interface SaveEncoding {
  readonly appVersion: string;
  readonly carried: CarriedParts;
  readonly carriedModules: CarriedModules;
}

/** Encodes a model for saving; rejects when it cannot. */
export type SaveEncoder = (model: BudgetModel, encoding: SaveEncoding) => Promise<Uint8Array>;

/** A request to the worker. Everything in it is plain data, so it is copied, never shared. */
export interface EncodeRequest {
  readonly id: number;
  readonly model: BudgetModel;
  readonly encoding: SaveEncoding;
}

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

/** How long a save waits for the worker before it gives up on it (H1.6.5). */
export const WORKER_REPLY_LIMIT_MS = 60_000;

/**
 * Encode on the page's own thread: for hosts without workers, and inside the worker itself.
 * @param digest - The digest the file's checksums use.
 * @returns The encoder.
 */
export function inlineEncoder(digest: Digest): SaveEncoder {
  return (model, encoding) => encodeFolio(model, { digest, ...encoding });
}

/**
 * Encode in a worker. Each request gets a number and waits for the reply with that number. A
 * worker that fails, sends a reply that cannot be read, or does not answer in time is given up:
 * every waiting save fails, and later saves encode with `fallback`, so saving never hangs.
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
  worker.addEventListener('message', (event) => {
    const reply = event.data;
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
      worker.postMessage({ id: nextId, model, encoding });
    });
  };
}

/**
 * Answer one request inside the worker.
 * @param request - The request the page sent.
 * @param encode - The encoder that does the work.
 * @returns The reply to send back.
 */
export async function answerEncodeRequest(
  request: EncodeRequest,
  encode: SaveEncoder,
): Promise<EncodeReply> {
  try {
    return { id: request.id, bytes: await encode(request.model, request.encoding) };
  } catch {
    return { id: request.id, failed: true };
  }
}
