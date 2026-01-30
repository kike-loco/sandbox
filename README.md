# Sandbox

Minimal npm workspace: MCP Supabase proxy and related tooling.

- **`.env`** is gitignored; copy from `.env.example` (if present) and set `PROJECT_URL`, `ANON_KEY`, `DATABASE_URL` for the MCP server.

## MCP server (Supabase proxy)

Streamable HTTP MCP server that exposes Supabase project tools (get_project_url, list_tables, execute_sql, query_table).

**Start from repo root:**

```bash
npm run mcp
```

Or from the MCP package:

```bash
cd mcp-supabase-server && npm run build && npm start
```

See **mcp-supabase-server/README.md** for env (.env), Cursor/LibreChat setup, and tools.

### MCP and Composer (Cursor)

- **Config file:** Add the MCP server in Cursor **Settings → MCP**, or in this repo at **`.cursor/mcp.json`** (create if missing). Example:

  ```json
  {
    "mcpServers": {
      "supabase-remote": {
        "url": "http://localhost:3100/mcp"
      }
    }
  }
  ```

- **Start the server first:** From repo root run `npm run mcp` (or start it in a separate terminal). The MCP must be reachable at `http://localhost:3100/mcp` before Cursor connects.

- **Using in Composer:** In Cursor, open **Composer** (Cmd+I / Ctrl+I). The AI can call MCP tools (e.g. `list_tables`, `execute_sql`) once the server is running and the MCP is configured. If the server isn’t listed or tools fail, check that the server is up and that Cursor MCP settings point at `http://localhost:3100/mcp`.

## Other

- **librechat/** — Docker Compose for LibreChat (Ollama + MCP on host)
- **supabase/** — Migrations and batch SQL
- **rutopia/** — PRD, CSV data
- **scripts/** — Python utilities (CSV load, API upsert)
