# Project 948 — Docker Deployment Control Center

A local-first DevOps project management platform for tracking applications, Docker images, CI/CD pipeline runs, deployments, and operational events.

## Technology
- Frontend: React 18, Vite, React Router, Axios, plain CSS
- Backend: Node.js, Express, mysql2, JWT, bcryptjs, express-validator
- Database: MySQL 8+
- DevOps assets: Dockerfiles, Docker Compose example, GitHub Actions workflow template

## Features
- JWT-based registration/login and protected routes
- Admin and Developer roles
- Dashboard statistics from MySQL
- Project management with search, status filters, sorting and pagination
- Pipeline run tracking
- Deployment tracking with status transitions
- Activity log and profile management
- Automatic database/table/index creation using `npm run db:init`
- Safe repeat initialization (does not drop application data)
- Health endpoint and centralized API error handling

## Local-first scope
Run the React and Node applications locally while connecting to the MySQL Server installed on Windows. Docker and CI/CD assets are included for project demonstration and the later DevOps phase. This setup does not deploy to AWS or Azure.

## Default administrator
Created only if no administrator account exists:
- Email: `admin@devops.local`
- Password: `Admin@12345`

Change the password immediately after first login. Do not use this demo password outside local development.

## Quick start
1. Install Node.js 20 LTS and MySQL Server 8.
2. Copy `backend/.env.example` to `backend/.env` and edit the MySQL values.
3. In a PowerShell terminal:
   ```powershell
   cd backend
   npm install
   npm run db:init
   npm run dev
   ```
4. In a second PowerShell terminal:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:5173

See `documentation/LOCAL_SETUP_AND_EXECUTION_GUIDE.pdf` for detailed Windows instructions and testing.

## API
Base URL: `http://localhost:5000/api`
- `GET /health`
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `GET|POST /projects`
- `GET|PUT|DELETE /projects/:id`
- `GET|POST /pipelines`
- `PATCH|DELETE /pipelines/:id`
- `GET|POST /deployments`
- `PATCH|DELETE /deployments/:id`
- `GET /dashboard/stats`
- `GET /activity`
- `PUT /users/profile`
- `PUT /users/password`

All routes except health, register and login require `Authorization: Bearer <token>`.

## Security notes
- Secrets belong in `backend/.env`; never commit it.
- Frontend environment variables are public and must never contain secrets.
- This is a student demonstration project. Before public production use, add HTTPS, rate limiting, refresh-token/session strategy, stronger audit controls, secret management, backups, and operational monitoring.
