import {
  CardanoReceiveDeviceEvent,
  ICardanoAccount,
} from '@cypherock/coin-support-cardano';
import {
  DialogBox,
  DialogBoxBody,
  Image,
  arrowGoldenForward,
  GenericConfirmDeviceGraphics,
  LeanBoxContainer,
  LeanBox,
  Throbber,
  ScrollableContainer,
} from '@cypherock/cysync-ui';
import React, { useEffect } from 'react';

import { selectLanguage, useAppSelector } from '~/store';

import { AddressDisplay } from './Components';

import { useReceiveDialog } from '../context';

export const VerifyStakeAddress: React.FC = () => {
  const { goTo, onRetry, deviceEvents, isFlowCompleted, selectedAccount } =
    useReceiveDialog();
  const lang = useAppSelector(selectLanguage);
  const texts = lang.strings.receive.receive;

  // the device shows the stake address before the payment address
  const stakeAddress =
    (selectedAccount as ICardanoAccount | undefined)?.extraData?.stakeAddress ??
    '';

  useEffect(() => {
    if (isFlowCompleted) {
      onRetry();
    }
  }, []);

  useEffect(() => {
    if (
      !isFlowCompleted &&
      deviceEvents[CardanoReceiveDeviceEvent.STAKE_ADDRESS_VERIFIED]
    ) {
      // on to the payment (receive) address
      goTo(2, 0);
    }
  }, [deviceEvents]);

  const dataArray = [
    {
      id: '0',
      leftImage: (
        <Image src={arrowGoldenForward} alt="arrowGoldenForward icon" />
      ),
      text: texts.actions.verifyStakeAddress,
      rightImage: <Throbber size={15} strokeWidth={2} />,
    },
  ];

  return (
    <DialogBox width={600}>
      <DialogBoxBody p={0} pt={5}>
        <GenericConfirmDeviceGraphics />
        <ScrollableContainer $maxHeight={{ def: '50vh', lg: '65vh' }}>
          <DialogBoxBody p={0} px={4} pb={5}>
            <AddressDisplay
              titlePrefix={texts.title.stakeAddressPrefix}
              titleSuffix={texts.title.suffix}
              addressLabel={texts.stakeAddressLabel}
              address={stakeAddress}
            />
            <LeanBoxContainer>
              {dataArray.map(data => (
                <LeanBox
                  key={data.id}
                  leftImage={data.leftImage}
                  rightImage={data.rightImage}
                  text={data.text}
                  id={data.id}
                  px={6}
                />
              ))}
            </LeanBoxContainer>
          </DialogBoxBody>
        </ScrollableContainer>
      </DialogBoxBody>
    </DialogBox>
  );
};
