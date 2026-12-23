// Deep import: only the WASM runner, not the whole Zcash coin support package
import { createZshieldRunner } from '@cypherock/coin-support-zcash/dist/esm/utils/zshield/runtime';

// Shielded (u1) Zcash sends: proving takes 10 to 20 s, so it runs here, off the UI thread
const zshield = createZshieldRunner(bytes => {
  crypto.getRandomValues(bytes);
});

export const buildZcashShielded = (request: string) => zshield.build(request);

export const warmUpZcashShielded = () => zshield.warmUp();
