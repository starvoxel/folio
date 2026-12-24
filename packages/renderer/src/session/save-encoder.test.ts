// ------------------------------
// save-encoder.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createBudget, decodeFolio, fixedClock, localDate } from '@folio/core';
import { describe, expect, it } from 'vitest';

import {
  answerEncodeRequest,
  inlineEncoder,
  workerEncoder,
  type EncodeReply,
  type EncodeRequest,
  type EncodeWorker,
  type SaveEncoding,
} from './save-encoder.js';
import { webDigest } from './web-digest.js';

const model = createBudget('Household', fixedClock(localDate('2026-12-19')));
const encoding: SaveEncoding = { appVersion: '0.0.0-test', carried: {}, carriedModules: {} };
const fallback = inlineEncoder(webDigest);

/**
 * A worker that answers on the page's thread, through the real request handler, after a copy, as
 * a real worker's messages are copied.
 * @param answer - Replaces the real answer, to make a reply fail or go missing.
 * @returns The worker and a way to make it fail.
 */
function fakeWorker(answer?: (request: EncodeRequest) => EncodeReply | null) {
  const listeners: {
    message: ((event: { data: EncodeReply }) => void)[];
    error: (() => void)[];
    messageerror: (() => void)[];
  } = { message: [], error: [], messageerror: [] };
  let terminated = 0;
  const worker: EncodeWorker = {
    postMessage: (request) => {
      const copy = structuredClone(request);
      void (async () => {
        const reply =
          answer === undefined
            ? await answerEncodeRequest(copy, inlineEncoder(webDigest))
            : answer(copy);
        if (reply !== null) {
          for (const listener of listeners.message) {
            listener({ data: reply });
          }
        }
      })();
    },
    addEventListener: (type: 'message' | 'error' | 'messageerror', listener: never) => {
      listeners[type].push(listener);
    },
    terminate: () => {
      terminated += 1;
    },
  };
  return {
    worker,
    terminations: () => terminated,
    crash: (kind: 'error' | 'messageerror' = 'error') => {
      for (const listener of listeners[kind]) {
        listener();
      }
    },
  };
}

describe('workerEncoder', () => {
  describe('aModel', () => {
    it('comesBackAsBytesThatDecodeToTheSameModel', async () => {
      const encode = workerEncoder(fakeWorker().worker, fallback);
      const bytes = await encode(model, encoding);
      const decoded = await decodeFolio(bytes, { digest: webDigest });
      expect(decoded.ok && decoded.value.model.settings.name).toBe('Household');
    });
  });

  describe('twoRequestsAtOnce', () => {
    it('eachGetTheirOwnReply', async () => {
      const encode = workerEncoder(fakeWorker().worker, fallback);
      const renamed = { ...model, settings: { ...model.settings, name: 'Other' } };
      const [first, second] = await Promise.all([
        encode(model, encoding),
        encode(renamed, encoding),
      ]);
      const names = await Promise.all(
        [first, second].map(async (bytes) => {
          const decoded = await decodeFolio(bytes, { digest: webDigest });
          return decoded.ok ? decoded.value.model.settings.name : null;
        }),
      );
      expect(names).toEqual(['Household', 'Other']);
    });
  });

  describe('aReplyThatSaysItFailed', () => {
    it('rejects', async () => {
      const encode = workerEncoder(
        fakeWorker((request) => ({ id: request.id, failed: true })).worker,
        fallback,
      );
      await expect(encode(model, encoding)).rejects.toThrow();
    });
  });

  describe('aWorkerThatStops', () => {
    it('rejectsEverySaveThatWaits', async () => {
      const { worker, crash } = fakeWorker(() => null);
      const encode = workerEncoder(worker, fallback);
      const waiting = encode(model, encoding);
      crash();
      await expect(waiting).rejects.toThrow();
    });

    it('encodesLaterSavesWithTheFallback', async () => {
      for (const kind of ['error', 'messageerror'] as const) {
        const { worker, crash } = fakeWorker(() => null);
        const encode = workerEncoder(worker, fallback);
        crash(kind);
        const decoded = await decodeFolio(await encode(model, encoding), { digest: webDigest });
        expect(decoded.ok).toBe(true);
      }
    });
  });

  describe('aWorkerThatNeverAnswers', () => {
    it('isGivenUpAfterTheLimitAndTheFallbackTakesOver', async () => {
      const { worker, terminations } = fakeWorker(() => null);
      const encode = workerEncoder(worker, fallback, 10);
      await expect(encode(model, encoding)).rejects.toThrow();
      expect(terminations()).toBe(1);
      const decoded = await decodeFolio(await encode(model, encoding), { digest: webDigest });
      expect(decoded.ok).toBe(true);
    });
  });
});

describe('answerEncodeRequest', () => {
  describe('anEncoderThatThrows', () => {
    it('repliesThatItFailed', async () => {
      const reply = await answerEncodeRequest({ id: 7, model, encoding }, () =>
        Promise.reject(new Error('no')),
      );
      expect(reply).toEqual({ id: 7, failed: true });
    });
  });
});
