import { insertInheritancePlan } from '@cypherock/cysync-core-services';

import { inheritancePlanService, toStoredPlanBilling } from '~/services';
import {
  createInheritanceDevSessionAuthTokenConfig,
  getInheritanceDevSessionWallets,
  isInheritanceDevSessionOwner,
} from '~/services/inheritance/devSession';
import { toLoggableError } from '~/services/utils';
import { getDB } from '~/utils';
import logger from '~/utils/logger';

import { getServerPlanDates } from './getServerPlanDates';

// Development only: copies the plans the local server holds for the seeded
// wallets into the local database, as Sync would do with a device.
export const importInheritanceDevSessionPlans = async () => {
  const db = getDB();

  for (const wallet of getInheritanceDevSessionWallets()) {
    if (!isInheritanceDevSessionOwner(wallet)) continue;

    try {
      const authTokenConfig =
        createInheritanceDevSessionAuthTokenConfig(wallet);
      const serverPlan = await inheritancePlanService.getPlan({
        authTokenConfig,
      });
      if (serverPlan.error) continue;

      const dates = await getServerPlanDates(authTokenConfig);
      if (!dates.purchasedAt || !dates.expireAt) {
        if (!serverPlan.result.subscription?.length) {
          await db.inheritancePlan.remove({ __id: wallet.walletId });
        }
        continue;
      }

      const fields = {
        purchasedAt: dates.purchasedAt,
        expireAt: dates.expireAt,
        ...(dates.billing
          ? { billing: toStoredPlanBilling(dates.billing) }
          : {}),
      };

      const existing = await db.inheritancePlan.getOne({
        __id: wallet.walletId,
      });

      if (existing) {
        await db.inheritancePlan.update({ __id: wallet.walletId }, fields);
      } else {
        await insertInheritancePlan(db, {
          walletId: wallet.walletId,
          walletName: wallet.walletName,
          isNominee: false,
          type: wallet.planType?.toLowerCase() === 'silver' ? 'silver' : 'gold',
          ...fields,
        });
      }
    } catch (error) {
      logger.error('Failed to import dev session plan', toLoggableError(error));
    }
  }
};
