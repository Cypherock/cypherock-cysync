import { setDB } from '@/utils/db';
import { createDB, Database } from './db';

const { runMigrations } = require('@cypherock/cysync-core-services');

let opening: Promise<Database> | undefined;

/**
 * Opens the database, registers it for `getDB` and runs migrations. Shared by
 * the UI and the background task, which can both start in the same runtime,
 * so the work is done once however many callers ask.
 */
export const openAppDatabase = (): Promise<Database> => {
  if (!opening) {
    opening = (async () => {
      const database = await createDB();
      setDB(database);
      await runMigrations(database);
      return database;
    })().catch(error => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
};
