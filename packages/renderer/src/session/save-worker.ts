// ------------------------------
// save-worker.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The save worker's entry: encodes each model the page sends and posts the bytes back. */

import {
  answerEncodeRequest,
  inlineEncoder,
  type EncodeReply,
  type EncodeRequest,
} from './save-encoder.js';
import { webDigest } from './web-digest.js';

/** The part of the worker's global scope this entry uses; the page's DOM types do not describe it. */
interface WorkerScope {
  addEventListener(type: 'message', listener: (event: MessageEvent<EncodeRequest>) => void): void;
  postMessage(message: EncodeReply, transfer: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;
const encode = inlineEncoder(webDigest);

/**
 * Encode one request and post the reply. The bytes move to the page instead of being copied.
 * @param request - The request the page sent.
 */
async function reply(request: EncodeRequest): Promise<void> {
  const answer = await answerEncodeRequest(request, encode);
  scope.postMessage(answer, 'bytes' in answer ? [answer.bytes.buffer] : []);
}

scope.addEventListener('message', (event) => {
  void reply(event.data);
});
