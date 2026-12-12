const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'project1_db',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const VALID_PRIORITIES = new Set(['Low', 'Medium', 'High']);
const VALID_STATUSES = new Set(['Todo', 'In Progress', 'Done']);
const VALID_CATEGORIES = new Set(['Frontend', 'Backend', 'Database', 'AWS Cloud', 'General']);

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      title VARCHAR(150) NOT NULL,
      description TEXT DEFAULT '',
      category VARCHAR(50) NOT NULL DEFAULT 'General',
      priority VARCHAR(20) NOT NULL DEFAULT 'Medium',
      status VARCHAR(20) NOT NULL DEFAULT 'Todo',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const countRes = await pool.query('SELECT COUNT(*)::int AS count FROM tasks');
  if (countRes.rows[0].count === 0) {
    await pool.query(`
      INSERT INTO tasks (title, description, category, priority, status) VALUES
        ('Containerize Frontend with Nginx', 'Serve responsive dashboard UI and reverse-proxy /api requests to backend container.', 'Frontend', 'High', 'Done'),
        ('Build Express REST API', 'Implement full CRUD endpoints (/api/tasks, /api/stats, /health) connected to PostgreSQL.', 'Backend', 'High', 'Done'),
        ('Configure PostgreSQL 16 Container', 'Initialize tasks schema with persistent Docker volume pgdata and healthchecks.', 'Database', 'High', 'Done'),
        ('Orchestrate with Docker Compose', 'Manage multi-container startup order, bridge networking, and environment variables.', 'General', 'Medium', 'In Progress'),
        ('Configure AWS Security Group (ap-southeast-2)', 'Allow ports 80/8080 for web traffic and keep port 5432 private.', 'AWS Cloud', 'High', 'Todo'),
        ('Deploy Containers to AWS EC2 / ECS', 'Launch project1 on AWS ap-southeast-2 using CloudFormation or ECR + ECS Fargate.', 'AWS Cloud', 'Medium', 'Todo');
    `);
  }
}

app.get('/health', async (_req, res) => {
  try {
    const dbRes = await pool.query('SELECT NOW() AS server_time, version() AS pg_version');
    res.json({
      status: 'ok',
      database: 'connected',
      dbHost: process.env.DB_HOST || 'db',
      dbSsl: process.env.DB_SSL === 'true',
      awsRegion: process.env.AWS_REGION || 'ap-southeast-2 (target)',
      uptimeSeconds: Math.floor(process.uptime()),
      serverTime: dbRes.rows[0].server_time,
    });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected', error: err.message });
  }
});

app.get('/api/stats', async (_req, res) => {
  try {
    const summaryRes = await pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'Todo')::int AS todo,
        COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
        COUNT(*) FILTER (WHERE status = 'Done')::int AS done
      FROM tasks
    `);
    const categoryRes = await pool.query(`
      SELECT category, COUNT(*)::int AS count
      FROM tasks
      GROUP BY category
      ORDER BY count DESC, category ASC
    `);
    res.json({
      summary: summaryRes.rows[0],
      byCategory: categoryRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function listTasks(req, res) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.status && VALID_STATUSES.has(req.query.status)) {
      params.push(req.query.status);
      conditions.push(`status = $${params.length}`);
    }
    if (req.query.category && VALID_CATEGORIES.has(req.query.category)) {
      params.push(req.query.category);
      conditions.push(`category = $${params.length}`);
    }
    if (req.query.search && req.query.search.trim()) {
      params.push(`%${req.query.search.trim()}%`);
      conditions.push(`(title ILIKE $${params.length} OR description ILIKE $${params.length})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, title, description, category, priority, status, created_at, updated_at
       FROM tasks
       ${whereClause}
       ORDER BY
         CASE status WHEN 'In Progress' THEN 1 WHEN 'Todo' THEN 2 ELSE 3 END,
         CASE priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,
         id DESC`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function createTask(req, res) {
  const body = req.body || {};
  const rawTitle = body.title ?? body.name;
  if (!rawTitle || typeof rawTitle !== 'string' || !rawTitle.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }

  const title = rawTitle.trim().slice(0, 150);
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const category = VALID_CATEGORIES.has(body.category) ? body.category : 'General';
  const priority = VALID_PRIORITIES.has(body.priority) ? body.priority : 'Medium';
  const status = VALID_STATUSES.has(body.status) ? body.status : 'Todo';

  try {
    const result = await pool.query(
      `INSERT INTO tasks (title, description, category, priority, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, description, category, priority, status, created_at, updated_at`,
      [title, description, category, priority, status]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

app.get('/api/tasks', listTasks);
app.get('/api/items', listTasks);

app.post('/api/tasks', createTask);
app.post('/api/items', createTask);

app.patch('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid task id' });
  }

  const body = req.body || {};
  const fields = [];
  const params = [];

  if (typeof body.title === 'string' && body.title.trim()) {
    params.push(body.title.trim().slice(0, 150));
    fields.push(`title = $${params.length}`);
  }
  if (typeof body.description === 'string') {
    params.push(body.description.trim());
    fields.push(`description = $${params.length}`);
  }
  if (VALID_CATEGORIES.has(body.category)) {
    params.push(body.category);
    fields.push(`category = $${params.length}`);
  }
  if (VALID_PRIORITIES.has(body.priority)) {
    params.push(body.priority);
    fields.push(`priority = $${params.length}`);
  }
  if (VALID_STATUSES.has(body.status)) {
    params.push(body.status);
    fields.push(`status = $${params.length}`);
  }

  if (fields.length === 0) {
    return res.status(400).json({ error: 'No valid fields provided for update' });
  }

  params.push(id);
  try {
    const result = await pool.query(
      `UPDATE tasks
       SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${params.length}
       RETURNING id, title, description, category, priority, status, created_at, updated_at`,
      params
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid task id' });
  }

  try {
    const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function start() {
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await ensureSchema();
      break;
    } catch (err) {
      console.error(`DB init attempt ${attempt} failed: ${err.message}`);
      if (attempt === 10) process.exit(1);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Backend listening on port ${PORT}`);
  });
}

start();
