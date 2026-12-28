import { BtcSupport } from '@cypherock/coin-support-btc';
import { CantonSupport } from '@cypherock/coin-support-canton';
import { CardanoSupport } from '@cypherock/coin-support-cardano';
import { EvmSupport } from '@cypherock/coin-support-evm';
import { IcpSupport } from '@cypherock/coin-support-icp';
import { CoinSupport } from '@cypherock/coin-support-interfaces';
import { NearSupport } from '@cypherock/coin-support-near';
import { SiaSupport } from '@cypherock/coin-support-sia';
import { SolanaSupport } from '@cypherock/coin-support-solana';
import { StarknetSupport } from '@cypherock/coin-support-starknet';
import { StellarSupport } from '@cypherock/coin-support-stellar';
import { TronSupport } from '@cypherock/coin-support-tron';
import { XrpSupport } from '@cypherock/coin-support-xrp';
import { coinFamiliesMap, CoinFamily } from '@cypherock/coins';

const coinSupportMap: Record<CoinFamily, CoinSupport> = {
  [coinFamiliesMap.bitcoin]: new BtcSupport(),
  [coinFamiliesMap.evm]: new EvmSupport(),
  [coinFamiliesMap.near]: new NearSupport(),
  [coinFamiliesMap.solana]: new SolanaSupport(),
  [coinFamiliesMap.tron]: new TronSupport(),
  [coinFamiliesMap.xrp]: new XrpSupport(),
  [coinFamiliesMap.stellar]: new StellarSupport(),
  [coinFamiliesMap.starknet]: new StarknetSupport(),
  [coinFamiliesMap.icp]: new IcpSupport(),
  [coinFamiliesMap.sia]: new SiaSupport(),
  [coinFamiliesMap.canton]: new CantonSupport(),
  [coinFamiliesMap.cardano]: new CardanoSupport(),
};

export const getCoinSupport = (coinFamily: string) => {
  const coinSupport: CoinSupport | undefined =
    coinSupportMap[coinFamily as CoinFamily];

  if (!coinSupport) {
    throw new Error(`No coin support exists for family ${coinFamily}`);
  }

  return coinSupport;
};
