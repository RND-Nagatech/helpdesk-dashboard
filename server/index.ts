import express from 'express';
import cors from 'cors';
import { ObjectId } from 'mongodb';
import { env } from './env';
import { getDb } from './db';
import {
  hashPassword,
  requireAuth,
  signToken,
  toObjectId,
  verifyPassword,
  type AuthedRequest,
} from './auth';

type AgentDoc = {
  _id: ObjectId;
  email: string;
  emailLower: string;
  fullName: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
};

type ConversationStatus = 'BOT' | 'WAITING_HELPDESK' | 'IN_PROGRESS' | 'CLOSED';
type ConversationPriority = 'normal' | 'high' | 'urgent';
type ConversationDoc = {
  _id: ObjectId;
  conversation_id: string;
  user_id: string;
  status: ConversationStatus;
  source: string;
  created_at: Date;
  updated_at: Date;
  assigned_to: string | null;
  priority: ConversationPriority;
};

type MessageSender = 'USER' | 'BOT' | 'ADMIN';
type MessageDoc = {
  _id: ObjectId;
  conversation_id: string;
  sender: MessageSender;
  message: string;
  created_at: Date;
  is_read: boolean;
};

const app = express();

app.use(cors());
app.use(express.json());

// Helper to wrap async route handlers and forward errors to Express
function asyncHandler(fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<any>) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Global process handlers to avoid node crash in dev when DB times out
process.on('unhandledRejection', (reason) => {
  // eslint-disable-next-line no-console
  console.error('Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  // eslint-disable-next-line no-console
  console.error('Uncaught Exception:', err);
});

// Automatically wrap async route handlers to ensure rejections go to Express error handler
['get', 'post', 'put', 'patch', 'delete'].forEach((method) => {
  // @ts-ignore
  const orig = (app as any)[method];
  // @ts-ignore
  (app as any)[method] = function (path: string, ...handlers: any[]) {
    const wrapped = handlers.map((h) => (h && h.constructor && h.constructor.name === 'AsyncFunction' ? asyncHandler(h) : h));
    return orig.call(this, path, ...wrapped);
  };
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

function requireChatbotKey(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.header('x-api-key');
  if (!key || key !== env.chatbotApiKey) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

function todayYyyyMmDd(): string {
  const d = new Date();
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

async function generateConversationId(): Promise<string> {
  const db = await getDb();
  const date = todayYyyyMmDd();
  const counterId = `CONV-${date}`;

  const result = await db.collection<{ _id: string; seq: number }>('counters').findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );

  const seq = result.value?.seq ?? 1;
  return `CONV-${date}-${String(seq).padStart(4, '0')}`;
}

function mapDashboardFilterToMongoStatuses(filter: string | undefined): string[] | null {
  switch (filter) {
    case undefined:
    case 'all':
      return null;
    case 'pending':
      return ['BOT', 'WAITING_HELPDESK', 'PENDING'];
    case 'in_progress':
      return ['IN_PROGRESS', 'ON_PROGRESS'];
    case 'resolved':
      return ['CLOSED', 'RESOLVED'];
    default:
      return null;
  }
}

function toConversationResponse(doc: ConversationDoc) {
  return {
    conversation_id: doc.conversation_id,
    user_id: doc.user_id,
    status: doc.status,
    source: doc.source,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
    assigned_to: doc.assigned_to,
    priority: doc.priority,
  };
}

function toMessageResponse(doc: MessageDoc) {
  return {
    id: doc._id.toHexString(),
    conversation_id: doc.conversation_id,
    sender: doc.sender,
    message: doc.message,
    created_at: doc.created_at.toISOString(),
    is_read: doc.is_read,
  };
}

app.post('/api/auth/register', async (req, res) => {
  const email = String(req.body?.email ?? '').trim();
  const password = String(req.body?.password ?? '');
  const fullName = String(req.body?.fullName ?? '').trim();

  if (!email || !password || !fullName) {
    res.status(400).json({ error: 'Email, password, dan nama lengkap wajib diisi' });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter' });
    return;
  }

  const emailLower = email.toLowerCase();
  const db = await getDb();

  const existing = await db.collection<AgentDoc>('agents').findOne({ emailLower });
  if (existing) {
    res.status(409).json({ error: 'Email sudah terdaftar' });
    return;
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  const insertResult = await db.collection<Omit<AgentDoc, '_id'>>('agents').insertOne({
    email,
    emailLower,
    fullName,
    passwordHash,
    createdAt: now,
    updatedAt: now,
  });

  res.status(201).json({
    id: insertResult.insertedId.toHexString(),
    email,
    fullName,
  });
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({ error: 'Email dan password wajib diisi' });
    return;
  }

  const emailLower = email.toLowerCase();
  const db = await getDb();
  const agent = await db.collection<AgentDoc>('agents').findOne({ emailLower });

  if (!agent) {
    res.status(401).json({ error: 'Email atau password salah' });
    return;
  }

  const ok = await verifyPassword(password, agent.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Email atau password salah' });
    return;
  }

  const token = signToken({ sub: agent._id.toHexString(), email: agent.email });
  res.json({
    token,
    user: {
      id: agent._id.toHexString(),
      email: agent.email,
      fullName: agent.fullName,
    },
  });
});

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  const db = await getDb();
  const agentId = req.auth?.sub;
  if (!agentId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const agent = await db
    .collection<AgentDoc>('agents')
    .findOne({ _id: toObjectId(agentId) }, { projection: { passwordHash: 0 } });

  if (!agent) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  res.json({
    id: agent._id.toHexString(),
    email: agent.email,
    fullName: agent.fullName,
  });
});

// Dashboard APIs (JWT)
app.get('/api/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const db = await getDb();
  const filter = String(req.query?.filter ?? 'all');
  const statuses = mapDashboardFilterToMongoStatuses(filter);

  const query: Partial<Pick<ConversationDoc, 'status'>> & {
    status?: { $in: ConversationStatus[] };
  } = {};

  if (statuses) {
    query.status = { $in: statuses };
  }


  // Ambil semua percakapan yang sesuai filter (urutkan terbaru dulu)
  const docs = await db
    .collection<ConversationDoc>('conversations')
    .find(query)
    .sort({ updated_at: -1 })
    .toArray();

  res.json(docs.map(toConversationResponse));
});

app.get('/api/conversations/:conversationId/messages', requireAuth, async (req: AuthedRequest, res) => {
  const db = await getDb();
  const conversationId = String(req.params.conversationId);

  const docs = await db
    .collection<MessageDoc>('messages')
    .find({ conversation_id: conversationId })
    .sort({ created_at: 1 })
    .limit(500)
    .toArray();

  res.json(docs.map(toMessageResponse));
});

app.post('/api/conversations/:conversationId/messages', requireAuth, async (req: AuthedRequest, res) => {
  const db = await getDb();
  const conversationId = String(req.params.conversationId);
  const message = String(req.body?.message ?? '').trim();
  const sender = String(req.body?.sender ?? 'ADMIN') as MessageSender;

  if (!message) {
    res.status(400).json({ error: 'Message wajib diisi' });
    return;
  }
  if (!['USER', 'BOT', 'ADMIN'].includes(sender)) {
    res.status(400).json({ error: 'Sender tidak valid' });
    return;
  }

  const now = new Date();
  const insertResult = await db.collection<Omit<MessageDoc, '_id'>>('messages').insertOne({
    conversation_id: conversationId,
    sender,
    message,
    created_at: now,
    is_read: false,
  });

  await db.collection<ConversationDoc>('conversations').updateOne(
    { conversation_id: conversationId },
    { $set: { updated_at: now } }
  );

  res.status(201).json({ id: insertResult.insertedId.toHexString() });
});

app.patch('/api/conversations/:conversationId/status', requireAuth, async (req: AuthedRequest, res) => {
  const db = await getDb();
  const conversationId = String(req.params.conversationId);
  const status = String(req.body?.status ?? '') as ConversationStatus;
  const assigned_to = req.body?.assigned_to === undefined ? undefined : String(req.body.assigned_to);

  // Debug log for tracing
  // eslint-disable-next-line no-console
  console.log(`[PATCH status] conversationId=${conversationId} status=${status} assigned_to=${assigned_to}`);

  if (!['BOT', 'WAITING_HELPDESK', 'IN_PROGRESS', 'CLOSED'].includes(status)) {
    res.status(400).json({ error: 'Status tidak valid' });
    return;
  }

  const now = new Date();
  const update: any = { status, updated_at: now };
  if (assigned_to !== undefined) update.assigned_to = assigned_to;

  const result = await db.collection<ConversationDoc>('conversations').findOneAndUpdate(
    { conversation_id: conversationId },
    { $set: update },
    { returnDocument: 'after' }
  );

  if (!result.value) {
    // eslint-disable-next-line no-console
    console.warn(`[PATCH status] conversation not found: ${conversationId}`);
    res.status(404).json({ error: 'Conversation tidak ditemukan' });
    return;
  }

  // Jika percakapan ditandai selesai oleh admin, kirim pesan bot untuk memberi tahu user
  if (status === 'CLOSED') {
    const now = new Date();
    try {
      const insertResult = await db.collection<Omit<MessageDoc, '_id'>>('messages').insertOne({
        conversation_id: conversationId,
        sender: 'BOT',
        message: 'Percakapan dengan admin telah selesai. Saya kembali membantu Anda',
        created_at: now,
        is_read: false,
      });
      // eslint-disable-next-line no-console
      console.log(`[PATCH status] inserted bot message id=${insertResult.insertedId.toHexString()} for ${conversationId}`);
    } catch (e: any) {
      // eslint-disable-next-line no-console
      console.error('[PATCH status] failed to insert bot message', e);
    }
    // pastikan updated_at di conversations sudah di-set (done above)
  }

  res.json(toConversationResponse(result.value));
});

// Chatbot integration APIs (x-api-key)
app.post('/api/chatbot/conversations', requireChatbotKey, async (req, res) => {
  const db = await getDb();
  const user_id = String(req.body?.user_id ?? '').trim();
  const source = String(req.body?.source ?? 'chatbot').trim() || 'chatbot';
  const priority = (String(req.body?.priority ?? 'normal') as ConversationPriority) || 'normal';
  const providedId = String(req.body?.conversation_id ?? '').trim();

  if (!user_id) {
    res.status(400).json({ error: 'user_id wajib diisi' });
    return;
  }
  if (!['normal', 'high', 'urgent'].includes(priority)) {
    res.status(400).json({ error: 'priority tidak valid' });
    return;
  }

  const conversation_id = providedId || (await generateConversationId());
  const now = new Date();

  const doc: Omit<ConversationDoc, '_id'> = {
    conversation_id,
    user_id,
    status: 'BOT',
    source,
    created_at: now,
    updated_at: now,
    assigned_to: null,
    priority,
  };

  try {
    await db.collection<Omit<ConversationDoc, '_id'>>('conversations').insertOne(doc);
  } catch (e: any) {
    // If exists, return existing
    const existing = await db.collection<ConversationDoc>('conversations').findOne({ conversation_id });
    if (existing) {
      res.json(toConversationResponse(existing));
      return;
    }
    throw e;
  }

  res.status(201).json(doc);
});

app.post('/api/chatbot/messages', requireChatbotKey, async (req, res) => {
  const db = await getDb();
  const conversation_id = String(req.body?.conversation_id ?? '').trim();
  const sender = String(req.body?.sender ?? '').trim() as MessageSender;
  const message = String(req.body?.message ?? '').trim();

  if (!conversation_id || !message) {
    res.status(400).json({ error: 'conversation_id dan message wajib diisi' });
    return;
  }
  if (!['USER', 'BOT', 'ADMIN'].includes(sender)) {
    res.status(400).json({ error: 'sender tidak valid' });
    return;
  }

  const now = new Date();
  const insertResult = await db.collection<Omit<MessageDoc, '_id'>>('messages').insertOne({
    conversation_id,
    sender,
    message,
    created_at: now,
    is_read: false,
  });

  await db.collection<ConversationDoc>('conversations').updateOne(
    { conversation_id },
    { $set: { updated_at: now } }
  );

  res.status(201).json({ id: insertResult.insertedId.toHexString() });
});

// Allow chatbot to fetch messages for a conversation using x-api-key
app.get('/api/chatbot/conversations/:conversationId/messages', requireChatbotKey, async (req, res) => {
  const db = await getDb();
  const conversationId = String(req.params.conversationId);

  const docs = await db
    .collection<MessageDoc>('messages')
    .find({ conversation_id: conversationId })
    .sort({ created_at: 1 })
    .limit(500)
    .toArray();

  res.json(docs.map(toMessageResponse));
});

app.patch('/api/chatbot/conversations/:conversationId/status', requireChatbotKey, async (req, res) => {
  const db = await getDb();
  const conversationId = String(req.params.conversationId);
  const status = String(req.body?.status ?? '') as ConversationStatus;

  if (!['BOT', 'WAITING_HELPDESK', 'IN_PROGRESS', 'CLOSED'].includes(status)) {
    res.status(400).json({ error: 'Status tidak valid' });
    return;
  }

  const now = new Date();
  const result = await db.collection<ConversationDoc>('conversations').findOneAndUpdate(
    { conversation_id: conversationId },
    { $set: { status, updated_at: now } },
    { returnDocument: 'after' }
  );

  if (!result.value) {
    res.status(404).json({ error: 'Conversation tidak ditemukan' });
    return;
  }

  res.json(toConversationResponse(result.value));
});


// Endpoint DELETE untuk hapus percakapan by conversation_id
app.delete('/api/conversations/:conversationId', requireAuth, async (req: AuthedRequest, res) => {
  const db = await getDb();
  const conversationId = String(req.params.conversationId);

  // Hapus percakapan berdasarkan conversation_id
  const result = await db.collection('conversations').deleteOne({ conversation_id: conversationId });

  if (result.deletedCount === 0) {
    res.status(404).json({ error: 'Conversation tidak ditemukan' });
    return;
  }

  // Hapus juga semua messages terkait percakapan ini
  await db.collection('messages').deleteMany({ conversation_id: conversationId });

  res.json({ success: true });
});

// Express error handler (must be added after routes)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // eslint-disable-next-line no-console
  console.error('API error:', err && err.message ? err.message : err);
  if (err && (err.name === 'MongoNetworkError' || err.code === 'ETIMEDOUT' || (err.cause && err.cause.code === 'ETIMEDOUT'))) {
    res.status(503).json({ error: 'Database unavailable' });
    return;
  }
  res.status(err?.status || 500).json({ error: err?.message || 'Internal server error' });
});

app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${env.port}`);
});

