# Sandbox

Minimal npm workspace: MCP Supabase proxy and related tooling. Uses an **already populated remote DB** (Supabase); no local data or rutopia assets in this repo.

**Populate `.env`** (gitignored). The MCP server requires these; leave none blank:

- `PROJECT_URL` — Supabase project URL  
- `PUBLISHABLE_KEY` or `ANON_KEY` — anon/public key  
- `DATABASE_URL` — Postgres connection string (URI)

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

See **mcp-supabase-server/README.md** for env (.env), LibreChat setup, and tools.

## Other

- **librechat/** — Docker Compose for LibreChat (Ollama + MCP on host). It is configured to use **Ollama** on the host (no API key). To use an external LLM instead, set the provider’s API key in `librechat/.env` (e.g. `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) or add a custom endpoint in `librechat/librechat.yaml`; see **librechat/README.md**.
