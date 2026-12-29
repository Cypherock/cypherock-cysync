import { useState, useRef, useCallback, useEffect } from 'react';
import { Observer, Subscription } from 'rxjs';
const { getCoinSupport } = require('@cypherock/coin-support');
import { IReceiveEvent } from '@cypherock/coin-support-interfaces';
import { ensureDependencies, getDB } from '@/utils';
import { IAccount } from '@cypherock/db-interfaces';
import logger from '@/utils/logger';

interface UseDeriveAddressProps {
  selectedAccount?: IAccount;
}

export const useDeriveAddress = ({
  selectedAccount,
}: UseDeriveAddressProps) => {
  const [derivedAddress, setDerivedAddress] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const flowSubscription = useRef<Subscription | undefined>();
  // Bumped on every clean-up, so a derivation that was still waiting for the
  // chain libraries does not start for an account the user has left.
  const requestId = useRef(0);

  const onError = (err: any) => {
    throw err;
  };

  const cleanUp = () => {
    requestId.current += 1;
    if (flowSubscription.current) {
      flowSubscription.current.unsubscribe();
      flowSubscription.current = undefined;
    }
  };

  const getFlowObserver = (): Observer<IReceiveEvent> => ({
    next: payload => {
      if (payload.address) {
        setDerivedAddress(payload.address);
        setIsLoading(false);
      }
    },
    error: err => {
      onError(err);
      cleanUp();
    },
    complete: () => {
      cleanUp();
    },
  });

  const getWalletAddress = useCallback(async () => {
    try {
      if (!selectedAccount) return;
      setIsLoading(true);
      const currentRequest = requestId.current;
      await ensureDependencies();
      if (currentRequest !== requestId.current) return;
      const coinSupport = getCoinSupport(selectedAccount.familyId);
      const subscription = coinSupport
        .receive({
          accountId: selectedAccount.__id ?? '',
          db: getDB(),
        })
        .subscribe(getFlowObserver());
      flowSubscription.current = subscription;
    } catch (error) {
      logger.error('Failed to derive address', error as any);
    }
  }, [selectedAccount]);

  useEffect(() => {
    if (selectedAccount) {
      getWalletAddress();
    }
    return cleanUp;
  }, [selectedAccount]);

  return { derivedAddress, isLoading };
};
