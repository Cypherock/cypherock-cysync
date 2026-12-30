import type {
  IBuildShieldedParams,
  IBuildShieldedResult,
  IZshieldRunner,
} from './types';

export type {
  IBuildShieldedParams,
  IBuildShieldedResult,
  IZshieldRunner,
} from './types';

// zshield's result JSON (native/zshield/src/lib.rs)
interface IZshieldResult {
  unsigned_tx: string;
  txid: string;
  sighashes: string[];
  ironwood_actions: number;
  ironwood_notes: { action_index: number; rseed: string }[];
}

// Set by the app (ZcashSupport.setShieldedBuilder): desktop runs it in a web worker
let runner: IZshieldRunner | undefined;

export const setZshieldRunner = (zshieldRunner: IZshieldRunner) => {
  runner = zshieldRunner;
};

const getZshieldRunner = () => {
  if (!runner) throw new Error('The shielded builder has not been set yet');
  return runner;
};

/** Builds the Ironwood bundle and its proof locally (zshield WASM). */
export const buildShieldedTransaction = async (
  params: IBuildShieldedParams,
): Promise<IBuildShieldedResult> => {
  const result: IZshieldResult = JSON.parse(
    await getZshieldRunner().build(
      JSON.stringify({
        network: 'main',
        branch_id: params.consensusBranchId,
        expiry_height: params.expiryHeight,
        inputs: params.inputs.map(input => ({
          txid: input.txid,
          vout: input.vout,
          value: input.value,
          script_pubkey: input.scriptPubKey,
        })),
        t_outputs: params.outputs.map(output => ({
          value: output.value,
          script_pubkey: output.scriptPubKey,
        })),
        ironwood_outputs: params.shieldedOutputs.map(output => ({
          address: output.address,
          value: output.value,
          ...(output.memo ? { memo: output.memo } : {}),
        })),
      }),
    ),
  );

  return {
    unsignedTransaction: result.unsigned_tx,
    txid: result.txid,
    sighashes: result.sighashes,
    ironwoodActions: result.ironwood_actions,
    shieldedOutputs: result.ironwood_notes.map(note => ({
      actionIndex: note.action_index,
      rseed: note.rseed,
    })),
  };
};

/** Builds the proving key in the background, so the send waits less. */
export const warmUpShieldedBuilder = () => {
  runner?.warmUp().catch(() => undefined);
};
