import path from "node:path"
import { config } from "dotenv"
config({ path: path.resolve(process.cwd(), "..", ".env") })
config()

import { randomUUID } from "node:crypto"
import express, { type Request, type Response } from "express"
import { createClient } from "@supabase/supabase-js"
import pg from "pg"
import { z } from "zod"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js"
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js"

// Env — required; fail fast if missing
const PROJECT_URL = process.env.PROJECT_URL ?? process.env.SUPABASE_URL ?? ""
const ANON_KEY =
  process.env.ANON_KEY ??
  process.env.PUBLISHABLE_KEY ??
  process.env.SUPABASE_ANON_KEY ??
  ""
const rawDbUrl = process.env.DATABASE_URL ?? ""

const missing: string[] = []
if (!PROJECT_URL.trim()) missing.push("PROJECT_URL or SUPABASE_URL")
if (!ANON_KEY.trim()) missing.push("ANON_KEY, PUBLISHABLE_KEY, or SUPABASE_ANON_KEY")
if (!rawDbUrl.trim()) missing.push("DATABASE_URL")
if (missing.length > 0) {
  console.error("[MCP] Missing required env vars:", missing.join(", "))
  console.error("Set them in .env (sandbox root) or the environment and restart.")
  process.exit(1)
}

// Rebuild URL with password encoded so special chars (#, @, :) don't break parsing
function normalizePostgresUrl(url: string): string {
  const m = url.match(/^(postgres(?:ql)?:\/\/)([^@]+)@(.+)$/)
  if (!m) return url
  const [, protocol, userinfo, hostPart] = m
  const colonIdx = userinfo.indexOf(":")
  if (colonIdx === -1) return url
  const user = userinfo.slice(0, colonIdx)
  const password = userinfo.slice(colonIdx + 1)
  return `${protocol}${user}:${encodeURIComponent(password)}@${hostPart}`
}
const DATABASE_URL = normalizePostgresUrl(rawDbUrl)

const supabase = createClient(PROJECT_URL, ANON_KEY)
const pgPool = new pg.Pool({ connectionString: DATABASE_URL, max: 2 })

const transports: Record<string, StreamableHTTPServerTransport> = {}

function log(level: "info" | "warn" | "error", msg: string, data?: Record<string, unknown>) {
  const ts = new Date().toISOString()
  const payload = data ? ` ${JSON.stringify(data)}` : ""
  const line = `[${ts}] [MCP] [${level.toUpperCase()}] ${msg}${payload}`
  if (level === "error") console.error(line)
  else console.log(line)
}

function text(msg: string): CallToolResult {
  return { content: [{ type: "text", text: msg }] }
}

function createMcp(): McpServer {
  const server = new McpServer(
    { name: "supabase-remote", version: "1.0.0" },
    { capabilities: { logging: {} } },
  )

  server.registerTool(
    "get_project_url",
    { description: "Gets the Supabase project API URL." },
    async () => text(PROJECT_URL || "PROJECT_URL not set"),
  )

  server.registerTool(
    "list_tables",
    {
      description:
        "List public tables and foreign keys. Requires DATABASE_URL.",
    },
    async (): Promise<CallToolResult> => {
      if (!pgPool) return text("DATABASE_URL not set. Add it to .env.")
      try {
        const [tablesRes, fkRes] = await Promise.all([
          pgPool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"),
          pgPool.query<{ table_name: string; column_name: string; foreign_table: string; foreign_column: string }>(`
            SELECT tc.table_name, kcu.column_name,
                   ccu.table_name AS foreign_table, ccu.column_name AS foreign_column
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
            JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
            WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
            ORDER BY tc.table_name, kcu.column_name
          `),
        ])
        const tables = tablesRes.rows.map((r: { tablename: string }) => r.tablename).join(", ")
        let out = `Tables: ${tables || "No tables"}`
        if (fkRes.rows.length > 0)
          out += "\n\nForeign keys:\n" + fkRes.rows.map((r) => `- ${r.table_name}.${r.column_name} → ${r.foreign_table}.${r.foreign_column}`).join("\n")
        return text(out)
      } catch (e) {
        return text(`Error: ${(e as Error).message}`)
      }
    },
  )

  server.registerTool(
    "execute_sql",
    {
      description:
        "Run read-only SQL (SELECT). Use list_tables to see FKs for JOINs.",
      inputSchema: { query: z.string().describe("SQL SELECT query") },
    },
    async ({ query }): Promise<CallToolResult> => {
      if (!pgPool) return text("DATABASE_URL not set.")
      try {
        const r = await pgPool.query(query)
        return text(r.rows.length > 0 ? JSON.stringify(r.rows, null, 2) : `OK (${r.rowCount ?? 0} rows)`)
      } catch (e) {
        return text(`Error: ${(e as Error).message}`)
      }
    },
  )

  if (supabase) {
    server.registerTool(
      "query_table",
      {
        description: "Select rows from a table via Supabase REST.",
        inputSchema: {
          table: z.string().describe("Table name (e.g. experiences_rows)"),
          limit: z.number().optional().default(10),
          offset: z.number().optional().default(0),
        },
      },
      async ({ table, limit, offset }) => {
        try {
          const { data, error } = await supabase.from(table).select("*").range(offset, offset + limit - 1)
          if (error) throw error
          return text(JSON.stringify(data ?? [], null, 2))
        } catch (e) {
          return text(`Error: ${(e as Error).message}`)
        }
      },
    )
  }

  return server
}

// Express app
const app = createMcpExpressApp({
  host: "0.0.0.0",
  allowedHosts: ["localhost", "127.0.0.1", "[::1]", "host.docker.internal"],
})
app.use(express.json({ limit: "1mb" }))
app.use((req, _res, next) => {
  log("info", `${req.method} ${req.path}`)
  next()
})

app.get("/health", (_req, res) => res.status(200).json({ ok: true, service: "mcp-supabase" }))

app.post("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined
  const body = req.body as { method?: string } | undefined
  const bodyMethod = typeof body?.method === "string" ? body.method : undefined
  const transportCount = Object.keys(transports).length

  log("info", "POST /mcp", {
    "mcp-session-id": sessionId ?? "(none)",
    method: bodyMethod ?? "(none)",
    transportCount,
    sessionIds: Object.keys(transports),
  })

  let transport: StreamableHTTPServerTransport | undefined = sessionId ? transports[sessionId] : undefined
  // Only use single-session fallback for non-initialize (e.g. tools/call), never for initialize
  if (!transport && !sessionId && transportCount === 1 && bodyMethod !== "initialize") {
    transport = transports[Object.keys(transports)[0]!]!
    log("info", "Using single-session fallback (no session ID in request)")
  }

  if (!transport) {
    if (bodyMethod !== "initialize") {
      log("warn", "400 Missing or invalid session", {
        reason: !sessionId ? "no session ID in header" : `session ID not in transports (have: ${transportCount})`,
        method: bodyMethod,
      })
      return res.status(400).json({ jsonrpc: "2.0", error: { code: -32000, message: "Missing or invalid session" }, id: null })
    }
    const newTransport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sid) => {
        transports[sid] = newTransport
        log("info", "Session initialized", { sessionId: sid, totalSessions: Object.keys(transports).length })
      },
    })
    newTransport.onclose = () => {
      if (newTransport.sessionId) {
        delete transports[newTransport.sessionId]
        log("info", "Session closed", { sessionId: newTransport.sessionId })
      }
    }
    await createMcp().connect(newTransport)
    transport = newTransport
  }
  try {
    await transport.handleRequest(req, res, req.body)
  } catch (e) {
    log("error", "handleRequest failed", { error: (e as Error).message })
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: (e as Error).message }, id: null })
  }
})

function handleStream(req: Request, res: Response) {
  const sessionId = req.headers["mcp-session-id"] as string | undefined
  const transport = sessionId && transports[sessionId]
  if (!transport) {
    log("warn", `${req.method} /mcp — no transport`, { "mcp-session-id": sessionId ?? "(none)", sessions: Object.keys(transports) })
    return res.status(400).send("Invalid or missing session ID")
  }
  transport.handleRequest(req, res)
}
app.get("/mcp", handleStream)
app.delete("/mcp", handleStream)

// Listen
const PORT = parseInt(process.env.MCP_PORT ?? "3100", 10)
const HOST = process.env.MCP_HOST ?? "0.0.0.0"
const server = app.listen(PORT, HOST, () => {
  console.log(`MCP Supabase at http://${HOST}:${PORT}/mcp — Ctrl+C to stop`)
  if (process.stdin && typeof process.stdin.ref === "function") process.stdin.ref()
})
server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") console.error(`Port ${PORT} in use. Run: lsof -i :${PORT} then kill <PID>`)
  else console.error(err)
  process.exit(1)
})
process.on("SIGINT", () => {
  pgPool?.end()
  process.exit(0)
})
