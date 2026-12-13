import {
  IReceiveEvent,
  IReceiveParams,
} from '@cypherock/coin-support-interfaces';
import { GetPublicKeysEvent } from '@cypherock/sdk-app-cardano';

export type ICardanoReceiveParams = IReceiveParams;

/**
 * Same values as `ReceiveDeviceEvent` (VERIFIED is the payment address), plus
 * the stake address which the device shows before the payment address.
 */
export enum CardanoReceiveDeviceEvent {
  INIT = 0,
  CONFIRMED = 1,
  PASSPHRASE_ENTERED = 2,
  CARD_TAPPED = 3,
  VERIFIED = 4,
  STAKE_ADDRESS_VERIFIED = 5,
}

export interface ICardanoReceiveEvent extends IReceiveEvent {
  device?: {
    isDone: boolean;
    events: Record<CardanoReceiveDeviceEvent, boolean | undefined>;
  };
}

export const receiveEventMap: Partial<
  Record<GetPublicKeysEvent, CardanoReceiveDeviceEvent | undefined>
> = {
  [GetPublicKeysEvent.INIT]: CardanoReceiveDeviceEvent.INIT,
  [GetPublicKeysEvent.CONFIRM]: CardanoReceiveDeviceEvent.CONFIRMED,
  [GetPublicKeysEvent.PASSPHRASE]: CardanoReceiveDeviceEvent.PASSPHRASE_ENTERED,
  [GetPublicKeysEvent.PIN_CARD]: CardanoReceiveDeviceEvent.CARD_TAPPED,
  [GetPublicKeysEvent.VERIFY_STAKE]:
    CardanoReceiveDeviceEvent.STAKE_ADDRESS_VERIFIED,
  [GetPublicKeysEvent.VERIFY_PAYMENT]: CardanoReceiveDeviceEvent.VERIFIED,
};
