// ------------------------------
// save-encoder.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createBudget, decodeFolio, fixedClock, id, localDate, type Account } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';
import {
  ENCODE_MESSAGE,
  encodeAnswerer,
  inlineEncoder,
  TRANSACTIONS_PER_MESSAGE,
  workerEncoder,
  type EncodeReply,
  type EncodeRequest,
  type EncodeWorker,
  type SaveEncoding,
} from './save-encoder.js';
import { webDigest } from './web-digest.js';

const model = createBudget('Household', fixedClock(localDate('2026-12-19')), SHIPPED_REGISTRY);
const ACCOUNT_ID = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const ACCOUNT: Omit<Account, 'id'> = {
  name: 'Everyday',
  type: 'chequing',
  owners: [],
  archivePeriods: [],
  startingBalance: null,
};
const encoding: SaveEncoding = { appVersion: '0.0.0-test', carried: {}, carriedModules: {} };
const fallback = inlineEncoder(webDigest, SHIPPED_REGISTRY);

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
  let messages = 0;
  const answerTo = encodeAnswerer(inlineEncoder(webDigest, SHIPPED_REGISTRY));
  const worker: EncodeWorker = {
    postMessage: (request) => {
      messages += 1;
      const copy = structuredClone(request);
      void (async () => {
        const reply = answer === undefined ? await answerTo(copy) : answer(copy);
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
    messagesSent: () => messages,
    crash: (kind: 'error' | 'messageerror' = 'error') => {
      for (const listener of listeners[kind]) {
        listener();
      }
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('workerEncoder', () => {
  describe('aModel', () => {
    it('comesBackAsBytesThatDecodeToTheSameModel', async () => {
      const encode = workerEncoder(fakeWorker().worker, fallback);
      const bytes = await encode(model, encoding);
      const decoded = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest: webDigest });
      expect(decoded.ok && decoded.value.model.settings.name).toBe('Household');
    });
  });

  describe('moreTransactionsThanOneMessageTakes', () => {
    const large = {
      ...model,
      accounts: [{ id: ACCOUNT_ID, ...ACCOUNT }],
      transactions: Array.from({ length: TRANSACTIONS_PER_MESSAGE + 1 }, (_, index) =>
        inventedTransaction(index, ACCOUNT_ID),
      ),
    };

    it('areSentInBatchesAndSavedInOrder', async () => {
      const { worker, messagesSent } = fakeWorker();
      const bytes = await workerEncoder(worker, fallback)(large, encoding);
      expect(messagesSent()).toBe(2);
      expect(bytes).toEqual(await fallback(large, encoding));
    });

    it('areSentWithoutWaitingOnTimersWhichAHiddenWindowHoldsBack', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      const { worker, messagesSent } = fakeWorker();
      await workerEncoder(worker, fallback)(large, encoding);
      expect(messagesSent()).toBe(2);
    });

    it('stopWhenTheWorkerDoes', async () => {
      const { worker, crash, messagesSent } = fakeWorker();
      const waiting = workerEncoder(worker, fallback)(large, encoding);
      crash();
      await expect(waiting).rejects.toThrow();
      expect(messagesSent()).toBe(1);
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
          const decoded = await decodeFolio(bytes, {
            registry: SHIPPED_REGISTRY,
            digest: webDigest,
          });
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

  describe('aMessageThatCannotBeSent', () => {
    it('rejectsThatSaveAtOnceAndKeepsTheWorker', async () => {
      const { worker, terminations } = fakeWorker();
      let copies = false;
      const encode = workerEncoder(
        {
          ...worker,
          postMessage: (request) => {
            if (!copies) {
              throw new Error('cannot be copied');
            }
            worker.postMessage(request);
          },
        },
        fallback,
      );
      await expect(encode(model, encoding)).rejects.toThrow();
      copies = true;
      const decoded = await decodeFolio(await encode(model, encoding), {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
      });
      expect(decoded.ok).toBe(true);
      expect(terminations()).toBe(0);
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
        const decoded = await decodeFolio(await encode(model, encoding), {
          registry: SHIPPED_REGISTRY,
          digest: webDigest,
        });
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
      const decoded = await decodeFolio(await encode(model, encoding), {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
      });
      expect(decoded.ok).toBe(true);
    });
  });
});

describe('encodeAnswerer', () => {
  describe('anEncoderThatThrows', () => {
    it('repliesThatItFailed', async () => {
      const answerTo = encodeAnswerer(() => Promise.reject(new Error('no')));
      const reply = await answerTo({ kind: ENCODE_MESSAGE.encode, id: 7, model, encoding });
      expect(reply).toEqual({ id: 7, failed: true });
    });
  });
});
