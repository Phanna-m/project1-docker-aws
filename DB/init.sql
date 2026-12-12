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

INSERT INTO tasks (title, description, category, priority, status)
SELECT * FROM (
  VALUES
    ('Containerize Frontend with Nginx', 'Serve responsive dashboard UI and reverse-proxy /api requests to backend container.', 'Frontend', 'High', 'Done'),
    ('Build Express REST API', 'Implement full CRUD endpoints (/api/tasks, /api/stats, /health) connected to PostgreSQL.', 'Backend', 'High', 'Done'),
    ('Configure PostgreSQL 16 Container', 'Initialize tasks schema with persistent Docker volume pgdata and healthchecks.', 'Database', 'High', 'Done'),
    ('Orchestrate with Docker Compose', 'Manage multi-container startup order, bridge networking, and environment variables.', 'General', 'Medium', 'In Progress'),
    ('Configure AWS Security Group (ap-southeast-2)', 'Allow ports 80/8080 for web traffic and keep port 5432 private.', 'AWS Cloud', 'High', 'Todo'),
    ('Deploy Containers to AWS EC2 / ECS', 'Launch project1 on AWS ap-southeast-2 using CloudFormation or ECR + ECS Fargate.', 'AWS Cloud', 'Medium', 'Todo')
) AS seed(title, description, category, priority, status)
WHERE NOT EXISTS (SELECT 1 FROM tasks LIMIT 1);
