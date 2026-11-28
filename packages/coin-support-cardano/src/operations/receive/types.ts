import {
  IReceiveEvent,
  IReceiveParams,
  ReceiveDeviceEvent,
} from '@cypherock/coin-support-interfaces';
import { GetPublicKeysEvent } from '@cypherock/sdk-app-cardano';

export type ICardanoReceiveParams = IReceiveParams;

export type ICardanoReceiveEvent = IReceiveEvent;

export const receiveEventMap: Partial<
  Record<GetPublicKeysEvent, ReceiveDeviceEvent | undefined>
> = {
  [GetPublicKeysEvent.INIT]: ReceiveDeviceEvent.INIT,
  [GetPublicKeysEvent.CONFIRM]: ReceiveDeviceEvent.CONFIRMED,
  [GetPublicKeysEvent.PASSPHRASE]: ReceiveDeviceEvent.PASSPHRASE_ENTERED,
  [GetPublicKeysEvent.PIN_CARD]: ReceiveDeviceEvent.CARD_TAPPED,
  // the receive address is verified once the payment address is confirmed
  [GetPublicKeysEvent.VERIFY_PAYMENT]: ReceiveDeviceEvent.VERIFIED,
};
