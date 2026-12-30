import React, { useEffect } from 'react';

import { importInheritanceDevSessionPlans } from '~/dialogs/Inheritance/hooks/devSession';
import { isInheritanceDevSessionEnabled } from '~/services/inheritance/devSession';
import { selectInheritancePlans, useAppSelector } from '~/store';

import { InheritancePlanList } from './PlanList';
import { InheritanceSetup } from './Setup';

export const InheritanceHome = () => {
  const inheritancePlans = useAppSelector(selectInheritancePlans);

  // Development only: pull seeded local-server plans into the local database.
  useEffect(() => {
    if (isInheritanceDevSessionEnabled()) importInheritanceDevSessionPlans();
  }, []);

  if (inheritancePlans.length <= 0) {
    return <InheritanceSetup />;
  }

  return <InheritancePlanList />;
};
