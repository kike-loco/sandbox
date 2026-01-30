# LibreChat (Ollama + MCP on host)

Runs LibreChat with:

- **Ollama** at `http://host.docker.internal:11434` (local) — no API key required
- **MCP server** (mcp-supabase-server) at `http://host.docker.internal:3100/mcp`

## LLM: Ollama vs external API

- **Ollama (default):** The stack is configured to use Ollama on the host. Ensure Ollama is running; no API key is needed.
- **External LLM (OpenAI, Anthropic, etc.):** Set the provider’s API key in **`librechat/.env`**, e.g. `OPENAI_API_KEY=sk-...` or `ANTHROPIC_API_KEY=sk-ant-...`. Restart with `docker compose up -d`. You can also add a custom endpoint in **`librechat/librechat.yaml`** under `endpoints.custom` (see [LibreChat docs](https://librechat.ai/docs/configuration/endpoints)).

## Prerequisites

1. **Ollama** running on the host (e.g. `ollama serve`).
2. **MCP server** running on the host: from `mcp-supabase-server`, run `npm run build && npm start` (port 3100).

## Run

```bash
cd librechat
docker compose up -d
```

Open **http://localhost:3080**, register or sign in, then:

- Choose the **Ollama** endpoint and a model (e.g. llama3.2).
- Enable the **Supabase (rutopia)** MCP tools in the chat/assistant tools.

## Stop

```bash
docker compose down
```

Data is in Docker volumes (`mongodb_data`, `meili_data`, `pgdata`). Add `-v` to remove volumes.
