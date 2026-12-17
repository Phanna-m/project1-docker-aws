# Project 1 — CloudTask 3-Tier Docker & AWS Midterm Project

A full-stack **Task & Cloud Resource Dashboard** built across 3 isolated Docker containers (**Nginx Frontend**, **Node.js 20 / Express API**, and **PostgreSQL 16 Database**), ready to run locally with Docker Compose and deploy to **AWS (`ap-southeast-2`)**.

## Architecture

```text
Browser (:8080)
   │
   ▼
[frontend] Nginx Alpine (:80 -> host :8080)
   ├── Static Dashboard UI (index.html)
   └── Reverse Proxy /api/* & /health ──▶ [backend] Node 20 + Express (:3000)
                                               │
                                               ▼
                                          [db] PostgreSQL 16 (:5432 -> host :5433)
                                               └── Volume: pgdata
```

## Folder Structure

```text
project1/
├── docker-compose.yml
├── .env.example
├── README.md
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── index.html
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── server.js
│   └── .dockerignore
├── DB/
│   ├── Dockerfile
│   └── init.sql
└── aws/
    ├── cloudformation-ec2.yaml
    ├── deploy-ec2.sh
    ├── push-ecr.ps1
    └── ecs-task-definition.json
```

## Run Locally

```bash
cd project1
docker compose up -d --build
docker compose ps
```

Open in browser:
- **Frontend Dashboard:** http://localhost:8080
- **Backend API:** http://localhost:3000/api/tasks
- **Stats API:** http://localhost:3000/api/stats
- **Health Check:** http://localhost:3000/health
- **PostgreSQL:** `localhost:5433` (mapped from container `5432` via `DB_HOST_PORT`)

Stop and remove containers:

```bash
docker compose down
```

---

## Connect & Deploy to AWS (`ap-southeast-2`)

### Option A: AWS EC2 via CloudFormation (Easiest — 1-Click Infra from AWS Console)
1. Open **AWS CloudFormation** in `ap-southeast-2` (Sydney).
2. Choose **Create stack -> With new resources -> Upload a template file** and upload `aws/cloudformation-ec2.yaml`.
3. Select an existing EC2 KeyPair and launch the stack. CloudFormation automatically creates:
   - A Security Group opening ports `80`, `8080`, `3000`, and `22` (keeping `5432` closed).
   - An Amazon Linux 2023 EC2 instance with Docker & Docker Compose pre-installed.
4. Copy `project1/` to the EC2 instance (`scp` or `git clone`) and run:
   ```bash
   cd project1
   bash aws/deploy-ec2.sh
   ```
5. Open `http://<EC2-Public-IP>:8080`.

### Option C: Public Domain + HTTPS (Let's Encrypt) on EC2
1. Create a public domain or free subdomain (e.g., on **DuckDNS**, **FreeDNS**, **Namecheap**, or **AWS Route 53**) with an `A` record pointing to your EC2 Public IP (`3.25.166.132`).
2. Ensure EC2 Security Group allows inbound TCP ports **80** (HTTP) and **443** (HTTPS).
3. Run the Let's Encrypt setup script on EC2:
   ```bash
   cd ~/project1
   bash aws/setup-https.sh <your-domain> <your-email>
   ```
4. Open `https://<your-domain>`.

### Option B: Amazon ECR + ECS Fargate + RDS PostgreSQL (Production)
1. Install **AWS CLI v2** (`winget install Amazon.AWSCLI`) and run `aws configure` (Region: `ap-southeast-2`).
2. Push images to ECR (`457951842842.dkr.ecr.ap-southeast-2.amazonaws.com`):
   ```powershell
   cd project1\aws
   .\push-ecr.ps1
   ```
3. Create an **Amazon RDS PostgreSQL** instance in `ap-southeast-2` and store the DB password in SSM Parameter Store (`/project1/db-password`).
4. Register `aws/ecs-task-definition.json` in **Amazon ECS** and run an ECS Fargate Service behind an Application Load Balancer.
