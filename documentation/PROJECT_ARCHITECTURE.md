# Architecture and demonstration notes

## Local runtime
Browser -> React/Vite (5173) -> Express REST API (5000) -> MySQL Server (3306).

## Why this is a DevOps-themed application
The platform records projects, pipeline runs, Docker image tags, deployment environments and release health. Dockerfiles and an example Compose file describe container packaging. The GitHub Actions workflow is a CI template that installs dependencies, checks backend syntax and builds the frontend.

## Important limitation
The local platform tracks deployment records; it does not remotely execute Docker commands against arbitrary hosts. Real container orchestration and remote deployment require a controlled runner/agent, authenticated registry access, secret storage, and target infrastructure. These are appropriate next-stage extensions, not capabilities to claim in this local version.
