import { RealmProvider, Realm } from '@realm/react';
import { PropsWithChildren, useEffect, useState } from 'react';
import { openAppDatabase } from './openDatabase';

export const CustomRealmProvider = ({ children }: PropsWithChildren) => {
  const [database, setDatabase] = useState<Realm | null>(null);

  useEffect(() => {
    const initializeDatabase = async () => {
      const dbInstance = await openAppDatabase();
      const realm = dbInstance.getRealm();
      if (realm) setDatabase(realm);
    };

    initializeDatabase();
  }, []);

  if (!database) {
    return null;
  }

  return <RealmProvider realm={database}>{children}</RealmProvider>;
};
