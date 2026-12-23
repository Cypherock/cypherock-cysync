import { base64 } from '@scure/base';

import type { IZshieldRunner } from './types';
import { ZSHIELD_WASM_BASE64 } from './wasm';

/**
 * Runs zshield.wasm (built from native/zshield) in the calling thread. Proving
 * takes 10 to 20 s, so on desktop this runs inside cySync's web worker; the
 * CLI and tests use it directly. Not exported from the package index, so the
 * 4 MB of WASM stays out of bundles that do not need it.
 */

interface IZshieldExports {
  memory: WebAssembly.Memory;
  zshield_alloc: (len: number) => number;
  zshield_free: (ptr: number, len: number) => void;
  zshield_build: (ptr: number, len: number) => number;
  zshield_warm_up: () => void;
}

// crypto.getRandomValues fills at most 65536 bytes per call
const RANDOM_CHUNK = 65536;

// WASM returns pointers as signed i32
const toPointer = (value: number) => (value < 0 ? value + 2 ** 32 : value);

const instantiate = async (
  fillRandom: (bytes: Uint8Array) => void,
): Promise<IZshieldExports> => {
  let exports: IZshieldExports | undefined;
  const { instance } = await WebAssembly.instantiate(
    base64.decode(ZSHIELD_WASM_BASE64),
    {
      env: {
        zshield_random: (ptr: number, len: number) => {
          if (!exports) throw new Error('zshield is not ready');
          const start = toPointer(ptr);
          for (let offset = 0; offset < len; offset += RANDOM_CHUNK) {
            fillRandom(
              new Uint8Array(
                exports.memory.buffer,
                start + offset,
                Math.min(RANDOM_CHUNK, len - offset),
              ),
            );
          }
        },
      },
    },
  );
  exports = instance.exports as unknown as IZshieldExports;
  return exports;
};

/** Result layout: 1 status byte (0 ok), 4-byte LE length, UTF-8 body (src/wasm.rs). */
const callBuild = (exports: IZshieldExports, request: string) => {
  const data = new TextEncoder().encode(request);
  const ptr = toPointer(exports.zshield_alloc(data.length));
  new Uint8Array(exports.memory.buffer, ptr, data.length).set(data);
  const result = toPointer(exports.zshield_build(ptr, data.length));
  const view = new DataView(exports.memory.buffer);
  const status = view.getUint8(result);
  const length = view.getUint32(result + 1, true);
  const body = new TextDecoder().decode(
    new Uint8Array(exports.memory.buffer, result + 5, length),
  );
  exports.zshield_free(result, 5 + length);
  return { status, body };
};

/** `fillRandom` must fill the bytes from a CSPRNG (crypto.getRandomValues). */
export const createZshieldRunner = (
  fillRandom: (bytes: Uint8Array) => void,
): IZshieldRunner => {
  let loading: Promise<IZshieldExports> | undefined;

  const run = async <T>(call: (exports: IZshieldExports) => T) => {
    loading ??= instantiate(fillRandom);
    const exports = await loading;
    try {
      return call(exports);
    } catch (error) {
      // A WASM trap leaves the instance unusable: load a new one next time
      loading = undefined;
      throw error;
    }
  };

  return {
    build: async request => {
      const { status, body } = await run(exports =>
        callBuild(exports, request),
      );
      if (status !== 0) throw new Error(body);
      return body;
    },
    warmUp: () => run(exports => exports.zshield_warm_up()),
  };
};
