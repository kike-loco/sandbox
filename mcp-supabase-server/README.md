# MCP Supabase Server (no auth)

Minimal MCP server that exposes the **remote Supabase** (sandbox project) over Streamable HTTP. No authentication on the MCP transport — for local use only.

## Tools

- **get_project_url** — Returns the Supabase project URL
- **list_tables** — List public tables (requires `DATABASE_URL` in env)
- **execute_sql** — Run read-only SQL (requires `DATABASE_URL` in env)
- **query_table** — Select rows from a table via REST (uses `PROJECT_URL` + `ANON_KEY`)

## Env

Load from sandbox root `.env` or set:

- `PROJECT_URL` or `SUPABASE_URL` — Supabase project URL
- `ANON_KEY` or `SUPABASE_ANON_KEY` — Anon key (for query_table)
- `DATABASE_URL` — Postgres connection string (for execute_sql, list_tables). If the password contains `#`, `@`, or `:`, it is auto-encoded. Get from Supabase: Settings → Database → Connection string (URI).
- `MCP_PORT` — Default `3100`
- `MCP_HOST` — Bind address; default `0.0.0.0` (so Docker/host can reach it)

## Run

**From sandbox root (recommended — uses root `.env`):**

```bash
npm run mcp
```

Runs in the foreground; press **Ctrl+C** to stop.

From `mcp-supabase-server`: `npm run build && npm start`.

## Attach in Cursor

Add to Cursor MCP settings (e.g. **Settings → MCP** or project `.cursor/mcp.json`). Streamable HTTP example:

```json
{
  "mcpServers": {
    "supabase-remote": {
      "url": "http://localhost:3100/mcp"
    }
  }
}
```

Start the server first (`npm run mcp` from sandbox root). Cursor must send `Accept: application/json, text/event-stream`; recent Cursor builds do this. If the MCP shows "No server info found", ensure the server is running and reload the window.

## Open WebUI (Docker)

1. **MCP URL in Open WebUI:** `http://host.docker.internal:3100/mcp`
2. **Host must be reachable from the container.** Start Open WebUI with:
   ```bash
   docker run -d -p 3000:8080 --add-host=host.docker.internal:host-gateway \
     -e OLLAMA_BASE_URL=http://host.docker.internal:11434 \
     -v open-webui:/app/backend/data --name open-webui --restart always \
     ghcr.io/open-webui/open-webui:main
   ```
   If the container already exists without `--add-host`, recreate it (back up data first):
   ```bash
   docker stop open-webui && docker rm open-webui
   # then run the command above
   ```
3. **Health check:** `GET http://host.docker.internal:3100/health` should return `{"ok":true}`.

## LibreChat (Docker)

LibreChat is configured in the sandbox at `librechat/` to use this MCP server and Ollama on the host.

1. **MCP URL:** `http://host.docker.internal:3100/mcp` (in `librechat/librechat.yaml` under `mcpServers.supabase-remote`).
2. **Ollama:** `http://host.docker.internal:11434/v1/` (in `librechat/librechat.yaml` under `custom`).
3. **Run:** From `librechat/`, run `docker compose up -d`. Open http://localhost:3000.
4. Ensure **mcpSettings.allowedDomains** in `librechat.yaml` includes `host.docker.internal` (already set).
