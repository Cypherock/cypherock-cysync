import { requireOptionalNativeModule } from 'expo';
import { AppRegistry, Platform } from 'react-native';

/**
 * On Android the OS starts the app headless for a background task, and React
 * Native fires no setTimeout/setInterval until an activity resumes, so work
 * that waits on a timer (or yields to one) would stall forever. A headless JS
 * task keeps timers running while it is active: the local `HeadlessTimers`
 * module starts one, and the hold below keeps it open until the work ends.
 * Android ends a background job after 10 minutes, so a hold for one never
 * outlives it by default.
 */
const HOLD_TIMEOUT_MS = 9 * 60 * 1000;

type HeadlessTimersModule = {
  startAsync(taskKey: string, timeoutMs: number): Promise<number>;
};

/**
 * Registers a headless task under `taskKey` (call at module load, from the
 * app entry) and returns a function that keeps timers running until the
 * function it resolves to is called, or `timeoutMs` passes. A no-op off
 * Android or without the native module.
 */
export const createTimersHold = (
  taskKey: string,
): ((timeoutMs?: number) => Promise<() => void>) => {
  let held: Promise<void> = Promise.resolve();
  AppRegistry.registerHeadlessTask(taskKey, () => () => held);

  return async (timeoutMs = HOLD_TIMEOUT_MS) => {
    const native =
      Platform.OS === 'android'
        ? requireOptionalNativeModule<HeadlessTimersModule>('HeadlessTimers')
        : null;
    if (!native) return () => {};
    let release: () => void = () => {};
    held = new Promise<void>(resolve => {
      release = resolve;
    });
    try {
      await native.startAsync(taskKey, timeoutMs);
    } catch (error) {
      release();
      throw error;
    }
    return release;
  };
};
