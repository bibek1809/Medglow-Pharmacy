// The staff part has its own database at Neon: employees, check-ins, leave, holidays, wishes and schedules.
// Orders, products, customers and the Google sign-in stay in Supabase. So the shop keeps working when Neon has a problem.
//
// createAdminClient (lib/supabase/server.ts) sends every question about a table below to this file. It understands the
// same words as Supabase, but only the ones the staff part uses. Tables: neon/staff.sql.
//   STAFF_DATABASE_URL  written by Vercel (Storage -> neon-violet-island -> connected with the prefix STAFF).

const TABLES: Record<string, string[]> = {
  employees: ['id'], staff_settings: ['id'], staff_holidays: ['day'], staff_attendance: ['id'], staff_leave: ['id'],
  staff_wishes: ['employee_id', 'week_start'], staff_schedules: ['week_start'], staff_saved_days: ['employee_id', 'source'],
}

const databaseUrl = () => process.env.STAFF_DATABASE_URL || process.env.STAFF_POSTGRES_URL || ''
export const isStaffTable = (table: string) => !!databaseUrl() && Object.hasOwn(TABLES, table)
export const isStaffWork = (name: string) => !!databaseUrl() && name === 'staff_clean_old'

type Problem = { message: string; code: string }
type Answer = { data: unknown; error: Problem | null; count: number | null; status: number; statusText: string }

/** Neon answers questions over https, so no connection stays open between two visits. */
async function ask(query: string, params: string[], again: boolean): Promise<{ rows: Record<string, unknown>[] } | Problem> {
  const url = new URL(databaseUrl())
  // Only for tests on your own computer: the made-up database answers there.
  const test = process.env.NODE_ENV === 'development' && url.hostname === 'localhost'
  try {
    const response = await fetch(test ? `http://${url.host}/sql` : `https://${url.hostname.replace(/^[^.]+\./, 'api.')}/sql`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(12_000),
      headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': databaseUrl(), 'Neon-Raw-Text-Output': 'false', 'Neon-Array-Mode': 'false' },
      body: JSON.stringify({ query, params }),
    })
    const answer = await response.json().catch(() => null)
    if (response.ok && Array.isArray(answer?.rows)) return answer
    if (again && response.status >= 500) return ask(query, params, false)
    return { message: 'The staff database refused the question', code: String(answer?.code || response.status) }
  } catch {
    if (again) return ask(query, params, false)
    return { message: 'The staff database does not answer', code: 'NO_ANSWER' }
  }
}

const name = (word: string) => { if (!/^[a-z_][a-z0-9_]*$/.test(word)) throw new Error('bad name in a staff question'); return `"${word}"` }

class Question implements PromiseLike<Answer> {
  private work: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private shown: string | null = null
  private body: Record<string, unknown> = {}
  private conflict: string[] | null = null
  private where: string[] = []
  private orders: string[] = []
  private cut = ''
  private params: string[] = []
  private one: '' | 'maybe' | 'exactly' = ''
  private onlyCount = false

  constructor(private table: string) {}

  /** A value always gets the type of its column, and it never becomes a part of the SQL text. */
  private record(values: Record<string, unknown>) {
    this.params.push(JSON.stringify(values))
    return `json_populate_record(null::public.${name(this.table)}, $${this.params.length}::text::json)`
  }
  private filter(column: string, sign: string, value: unknown) {
    this.where.push(`t.${name(column)} ${sign} (${this.record({ [column]: value })}).${name(column)}`)
    return this
  }

  select(columns = '*', { head = false }: { count?: 'exact'; head?: boolean } = {}) { this.shown = columns; this.onlyCount = head; return this }
  insert(body: Record<string, unknown>) { this.work = 'insert'; this.body = body; return this }
  upsert(body: Record<string, unknown>, { onConflict }: { onConflict?: string } = {}) { this.conflict = onConflict?.split(',') || TABLES[this.table]; return this.insert(body) }
  update(body: Record<string, unknown>) { this.work = 'update'; this.body = body; return this }
  delete() { this.work = 'delete'; return this }
  eq(column: string, value: unknown) { return this.filter(column, '=', value) }
  gt(column: string, value: unknown) { return this.filter(column, '>', value) }
  gte(column: string, value: unknown) { return this.filter(column, '>=', value) }
  lte(column: string, value: unknown) { return this.filter(column, '<=', value) }
  order(column: string, { ascending = true }: { ascending?: boolean } = {}) { this.orders.push(`t.${name(column)}${ascending ? '' : ' desc'}`); return this }
  limit(count: number) { this.cut = ` limit ${Math.trunc(count)}`; return this }
  range(from: number, to: number) { this.cut = ` limit ${Math.trunc(to - from + 1)} offset ${Math.trunc(from)}`; return this }
  maybeSingle() { this.one = 'maybe'; return this }
  single() { this.one = 'exactly'; return this }

  /** "*" and column names, and "employees(id, level)" for the person a row belongs to. */
  private columns() {
    return (this.shown || '*').split(/,(?![^(]*\))/).map((part) => part.trim()).map((part) => {
      if (part === '*') return 't.*'
      const person = part.match(/^employees\((.+)\)$/)
      if (!person) return `t.${name(part)}`
      return `(select json_build_object(${person[1].split(',').map((column) => `'${name(column.trim()).slice(1, -1)}', e.${name(column.trim())}`).join(', ')}) from public.employees e where e.id = t.employee_id) as employees`
    }).join(', ')
  }

  private text() {
    const table = `public.${name(this.table)}`, where = this.where.length ? ` where ${this.where.join(' and ')}` : ''
    if (this.work === 'select' && this.onlyCount) return `select count(*)::int as count from ${table} t${where}`
    let rows = `${table} t${where}`
    if (this.work !== 'select') {
      // As in Supabase: a change of every row at once is always a mistake.
      if (this.work !== 'insert' && !where) throw new Error('a staff change needs a filter')
      const keys = Object.keys(JSON.parse(JSON.stringify(this.body))).map(name), list = keys.join(', ')
      const change = this.work === 'insert'
        ? `insert into ${table} as t (${list}) select ${list} from ${this.record(this.body)}${this.conflict ? ` on conflict (${this.conflict.map(name).join(', ')}) do update set ${keys.map((key) => `${key} = excluded.${key}`).join(', ')}` : ''}`
        : this.work === 'update' ? `update ${table} t set ${keys.map((key) => `${key} = n.${key}`).join(', ')} from ${this.record(this.body)} n${where}` : `delete from ${table} t${where}`
      rows = `changed t`
      return `with changed as (${change} returning t.*) select coalesce(json_agg(r), '[]'::json) as rows from (select ${this.columns()} from ${rows}) r`
    }
    return `select coalesce(json_agg(r), '[]'::json) as rows from (select ${this.columns()} from ${rows}${this.orders.length ? ` order by ${this.orders.join(', ')}` : ''}${this.cut}) r`
  }

  private async run(): Promise<Answer> {
    const done = (data: unknown, error: Problem | null = null, count: number | null = null): Answer => ({ data, error, count, status: error ? 400 : 200, statusText: '' })
    const answer = await ask(this.text(), this.params, this.work === 'select')
    if (!('rows' in answer)) return done(null, answer)
    const first = answer.rows[0]
    if (this.onlyCount) return done(null, null, Number(first?.count || 0))
    const rows = (typeof first?.rows === 'string' ? JSON.parse(first.rows) : first?.rows || []) as unknown[]
    if (this.work !== 'select' && this.shown === null) return done(null)
    if (!this.one) return done(rows)
    if (rows.length > 1 || (this.one === 'exactly' && !rows.length)) return done(null, { message: 'not exactly one row', code: 'PGRST116' })
    return done(rows[0] ?? null)
  }

  then<A = Answer, B = never>(good?: ((answer: Answer) => A | PromiseLike<A>) | null, bad?: ((reason: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.run().then(good, bad)
  }
}

export const staffTable = (table: string) => new Question(table)

/** Deletes staff records from before a day. The function is in neon/staff.sql. */
export async function staffCleanOld(before: string): Promise<Answer> {
  const answer = await ask('select public.staff_clean_old($1::text::date) as total', [before], false)
  return 'rows' in answer ? { data: answer.rows[0]?.total, error: null, count: null, status: 200, statusText: '' } : { data: null, error: answer, count: null, status: 400, statusText: '' }
}
