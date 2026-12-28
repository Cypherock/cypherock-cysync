import { fill } from '~/components/PrivateSendTimeline';
import { selectLanguage, useAppSelector } from '~/store';

import { useSendDialog } from '../../../context';

// Round a minimum up to 6 significant digits so it is never understated
const roundUp = (value: number) => {
  const scale = 10 ** (5 - Math.floor(Math.log10(value)));
  return Math.ceil(value * scale) / scale;
};

// Returns the error (red) for an invalid amount, or the minimum as a grey hint
export const usePrivateSendAmountError = (): {
  error?: string;
  hint?: string;
} => {
  const {
    isPrivateSend,
    privateEstimateError,
    privateErrorMin,
    privateErrorMax,
    privateLimits,
    privateDefaultUnit,
  } = useSendDialog();
  const lang = useAppSelector(selectLanguage);
  const text = lang.strings.send.privateSend.inlineErrors;

  if (!isPrivateSend) return {};

  if (privateEstimateError === 'amountTooLow' && privateErrorMin) {
    return {
      error: fill(text.belowMin, {
        min: String(roundUp(privateErrorMin.value)),
        unit: privateErrorMin.isUsd ? 'USD' : privateDefaultUnit,
      }),
    };
  }
  if (privateEstimateError === 'amountTooHigh' && privateErrorMax) {
    return {
      error: fill(text.aboveMax, {
        max: String(Math.floor(privateErrorMax * 1e6) / 1e6),
        unit: privateDefaultUnit,
      }),
    };
  }
  if (privateLimits && privateLimits.min > 0) {
    return {
      hint: fill(text.belowMin, {
        min: String(roundUp(privateLimits.min)),
        unit: privateDefaultUnit,
      }),
    };
  }
  return {};
};
