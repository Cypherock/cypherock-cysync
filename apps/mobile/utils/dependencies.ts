import '@/polyfills';
import logger, { createServiceLogger, updateLogger } from './logger';

const { BtcSupport } = require('@cypherock/coin-support-btc');
const { EvmSupport } = require('@cypherock/coin-support-evm');
const { NearSupport } = require('@cypherock/coin-support-near');
const { SolanaSupport } = require('@cypherock/coin-support-solana');
const { StarknetSupport } = require('@cypherock/coin-support-starknet');
import { StellarSupport } from '@cypherock/coin-support-stellar';
const { TronSupport } = require('@cypherock/coin-support-tron');
const { XrpSupport } = require('@cypherock/coin-support-xrp');
const { IcpSupport } = require('@cypherock/coin-support-icp');
const { configurePlatform } = require('@cypherock/cysync-core-services');

let resolveReady: () => void = () => {};
/**
 * Resolves once every chain library has been handed to coin-support. The
 * injection runs after the first frame, so anything that reaches a
 * coin-support operation needing those libraries (account sync, address
 * derivation) awaits this instead of assuming module scope already paid for
 * it. Reading stored data (graph, allocations, history) does not need them.
 */
export const dependenciesReady = new Promise<void>(resolve => {
  resolveReady = resolve;
});

type Injector = () => void;

let injectionStarted = false;

/**
 * Hands each chain library to its coin-support package. Split per family and
 * run one chunk per tick so React can commit the first screens between the
 * heavy initialisers; a single synchronous pass at module scope held up the
 * first frame.
 */
export const setGlobalDependencies = () => {
  if (injectionStarted) return;
  injectionStarted = true;

  const injectors: Injector[] = [
    () => {
      EvmSupport.setEthersLibrary(require('ethers'));
      EvmSupport.setWeb3Library(require('web3'));
    },
    () => {
      BtcSupport.setBitcoinLibrary(require('bitcoinjs-lib'));
    },
    () => {
      SolanaSupport.setWeb3Library(require('@solana/web3.js'));
      SolanaSupport.setSplTokenLibrary(require('@solana/spl-token'));
    },
    () => {
      const TronWeb = require('tronweb');
      TronSupport.setTronWeb(
        new TronWeb({ fullHost: 'https://api.trongrid.io' }),
      );
    },
    () => {
      StellarSupport.setStellarLib(require('stellar-sdk'));
    },
    () => {
      XrpSupport.setXrpLib(require('xrpl'));
    },
    () => {
      StarknetSupport.setStarknetLib(require('starknet'));
    },
    () => {
      NearSupport.setNearApiJs(require('near-api-js'));
    },
    () => {
      IcpSupport.setDfinityLib({
        agent: require('@dfinity/agent'),
        icp: require('@dfinity/ledger-icp'),
        candid: require('@dfinity/candid'),
        principal: require('@dfinity/principal'),
      });
    },
  ];

  const runNext = () => {
    const inject = injectors.shift();
    if (!inject) {
      logger.info('All dependencies injected successfully');
      resolveReady();
      return;
    }
    try {
      inject();
    } catch (error) {
      // One family failing must not leave the others without their library.
      logger.error('Failed to inject dependencies', { error });
    }
    setTimeout(runNext, 0);
  };

  runNext();
};

/**
 * For callers that need the chain libraries: starts the injection if nothing
 * has yet, so a caller can never wait on a load that was not started.
 */
export const ensureDependencies = () => {
  setGlobalDependencies();
  return dependenciesReady;
};

export const setCoreDependencies = () => {
  configurePlatform('react-native');
  updateLogger(createServiceLogger);
};
