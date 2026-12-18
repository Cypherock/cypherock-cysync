/* eslint-disable no-bitwise */
import { CardanoNetwork } from '@cypherock/coins';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { blake2b } from '@noble/hashes/blake2b';
import { bech32 } from 'bech32';

// Shelley addresses exceed the BIP-173 90 character limit
const BECH32_LIMIT = 1023;

const KEY_HASH_LENGTH = 28;
const BASE_ADDRESS_LENGTH = 1 + 2 * KEY_HASH_LENGTH; // 57
const ENTERPRISE_ADDRESS_LENGTH = 1 + KEY_HASH_LENGTH; // 29

/*
 * Shelley address header: high nibble = type, low nibble = network id.
 * Header types: https://cips.cardano.org/cip/CIP-0019
 * Bech32 prefixes (addr, addr_test, stake, stake_test):
 * https://cips.cardano.org/cip/CIP-0005
 */
const ADDRESS_TYPE_BASE_KEY_KEY = 0x0;
const ADDRESS_TYPE_REWARD_KEY = 0xe;

export const getNetworkId = (network: CardanoNetwork) =>
  network === 'mainnet' ? 0x01 : 0x00;

export const getPaymentPrefix = (network: CardanoNetwork) =>
  network === 'mainnet' ? 'addr' : 'addr_test';

export const getStakePrefix = (network: CardanoNetwork) =>
  network === 'mainnet' ? 'stake' : 'stake_test';

export const hashPublicKey = (publicKey: Uint8Array) =>
  blake2b(publicKey, { dkLen: KEY_HASH_LENGTH });

const encode = (prefix: string, bytes: Uint8Array) =>
  bech32.encode(prefix, bech32.toWords(bytes), BECH32_LIMIT);

export const decodeAddress = (address: string) => {
  const { prefix, words } = bech32.decode(address, BECH32_LIMIT);
  return { prefix, bytes: Uint8Array.from(bech32.fromWords(words)) };
};

/** Base address (payment key hash + stake key hash), as shown by the X1 */
export const deriveBaseAddress = (
  paymentPublicKeyHex: string,
  stakePublicKeyHex: string,
  network: CardanoNetwork,
) => {
  const bytes = new Uint8Array(BASE_ADDRESS_LENGTH);
  bytes[0] = (ADDRESS_TYPE_BASE_KEY_KEY << 4) | getNetworkId(network);
  bytes.set(hashPublicKey(hexToUint8Array(paymentPublicKeyHex)), 1);
  bytes.set(
    hashPublicKey(hexToUint8Array(stakePublicKeyHex)),
    1 + KEY_HASH_LENGTH,
  );
  return encode(getPaymentPrefix(network), bytes);
};

/** Reward (stake) address */
export const deriveStakeAddress = (
  stakePublicKeyHex: string,
  network: CardanoNetwork,
) => {
  const bytes = new Uint8Array(1 + KEY_HASH_LENGTH);
  bytes[0] = (ADDRESS_TYPE_REWARD_KEY << 4) | getNetworkId(network);
  bytes.set(hashPublicKey(hexToUint8Array(stakePublicKeyHex)), 1);
  return encode(getStakePrefix(network), bytes);
};

/**
 * Accepts exactly what the X1 firmware accepts as a transaction output:
 *  - base address        (types 0-3, 57 bytes)
 *  - enterprise address  (types 6-7, 29 bytes)
 * on the given network. Pointer, reward and Byron addresses are rejected.
 */
export const isValidOutputAddress = (
  address: string,
  network: CardanoNetwork,
): boolean => {
  try {
    const { prefix, bytes } = decodeAddress(address);
    if (prefix !== getPaymentPrefix(network) || bytes.length < 1) return false;

    const type = bytes[0] >> 4;
    const networkId = bytes[0] & 0x0f;
    if (networkId !== getNetworkId(network)) return false;

    if (type <= 3) return bytes.length === BASE_ADDRESS_LENGTH;
    if (type === 6 || type === 7) {
      return bytes.length === ENTERPRISE_ADDRESS_LENGTH;
    }
    return false;
  } catch {
    return false;
  }
};

/** Raw address bytes for embedding in a transaction output */
export const addressToBytes = (address: string) => decodeAddress(address).bytes;
