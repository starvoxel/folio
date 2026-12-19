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
  addEventListener(type: 'error', listener: () => void): void;
}

/**
 * Encode on the page's own thread: for hosts without workers, and inside the worker itself.
 * @param digest - The digest the file's checksums use.
 * @returns The encoder.
 */
export function inlineEncoder(digest: Digest): SaveEncoder {
  return (model, encoding) => encodeFolio(model, { digest, ...encoding });
}

/**
 * Encode in a worker. Each request gets a number and waits for the reply with that number; if the
 * worker fails, every waiting save fails, and the next save tries again.
 * @param worker - The worker, already started.
 * @returns The encoder.
 */
export function workerEncoder(worker: EncodeWorker): SaveEncoder {
  let nextId = 0;
  const waiting = new Map<
    number,
    { readonly resolve: (bytes: Uint8Array) => void; readonly reject: (error: Error) => void }
  >();
  worker.addEventListener('message', (event) => {
    const reply = event.data;
    const request = waiting.get(reply.id);
    waiting.delete(reply.id);
    if ('bytes' in reply) {
      request?.resolve(reply.bytes);
    } else {
      request?.reject(new Error('The save worker could not encode the budget'));
    }
  });
  worker.addEventListener('error', () => {
    for (const request of waiting.values()) {
      request.reject(new Error('The save worker stopped'));
    }
    waiting.clear();
  });
  return (model, encoding) =>
    new Promise((resolve, reject) => {
      nextId += 1;
      waiting.set(nextId, { resolve, reject });
      worker.postMessage({ id: nextId, model, encoding });
    });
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
