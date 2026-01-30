import path from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import pg from "pg"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
config({ path: path.resolve(__dirname, "../..", ".env") })
config()

const rawDbUrl = process.env.DATABASE_URL ?? ""
if (!rawDbUrl.trim()) {
  console.error("DATABASE_URL not set in .env")
  process.exit(1)
}

function normalizePostgresUrl(url) {
  const m = url.match(/^(postgres(?:ql)?:\/\/)([^@]+)@(.+)$/)
  if (!m) return url
  const [, protocol, userinfo, hostPart] = m
  const colonIdx = userinfo.indexOf(":")
  if (colonIdx === -1) return url
  const user = userinfo.slice(0, colonIdx)
  const password = userinfo.slice(colonIdx + 1)
  return `${protocol}${user}:${encodeURIComponent(password)}@${hostPart}`
}

const pool = new pg.Pool({ connectionString: normalizePostgresUrl(rawDbUrl), max: 1 })

const [tablesRes, columnsRes, fkRes] = await Promise.all([
  pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"),
  pool.query(`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
  `),
  pool.query(`
    SELECT tc.table_name, kcu.column_name,
           ccu.table_name AS foreign_table, ccu.column_name AS foreign_column
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
    ORDER BY tc.table_name, kcu.column_name
  `),
])

pool.end()

const tables = tablesRes.rows.map((r) => r.tablename)
const columns = columnsRes.rows
const fks = fkRes.rows

console.log("Tables:", tables.join(", ") || "none")
console.log("")

const byTable = {}
for (const c of columns) {
  if (!byTable[c.table_name]) byTable[c.table_name] = []
  byTable[c.table_name].push(c)
}

for (const t of tables) {
  const cols = byTable[t] || []
  console.log(`${t}:`)
  for (const c of cols) {
    const nullable = c.is_nullable === "YES" ? " nullable" : ""
    const fk = fks.find((f) => f.table_name === t && f.column_name === c.column_name)
    const fkStr = fk ? ` → ${fk.foreign_table}.${fk.foreign_column}` : ""
    console.log(`  - ${c.column_name}: ${c.data_type}${nullable}${fkStr}`)
  }
  console.log("")
}
