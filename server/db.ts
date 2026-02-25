import { Db, MongoClient } from 'mongodb';
import { env } from './env';

let client: MongoClient | null = null;
let db: Db | null = null;

export async function getDb(): Promise<Db> {
  if (db) return db;

  // Ensure we prefer primary for reads to avoid replication lag showing stale data
  client = new MongoClient(env.mongoUri, { readPreference: 'primary' });
  await client.connect();
  db = client.db();

  await db.collection('agents').createIndex({ emailLower: 1 }, { unique: true });

  await db.collection('conversations').createIndex({ conversation_id: 1 }, { unique: true });
  await db.collection('conversations').createIndex({ updated_at: -1 });
  await db.collection('messages').createIndex({ conversation_id: 1, created_at: 1 });

  return db;
}

export async function closeDb(): Promise<void> {
  if (!client) return;
  await client.close();
  client = null;
  db = null;
}
