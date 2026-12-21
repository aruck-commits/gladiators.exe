import type { Row, FakeSupabase, FakeUser, QueryResult } from "./types";

export type { Row, FakeSupabase, FakeUser } from "./types";

type Filter = (row: Row) => boolean;
type OrderSpec = { column: string; ascending: boolean };
type Mutation = "select" | "insert" | "update" | "upsert";

let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `fake-row-${idCounter}`;
}

class FakeQueryBuilder {
  private filters: Filter[] = [];
  private orderSpec: OrderSpec | null = null;
  private maxRows: number | null = null;
  private operation: Mutation = "select";
  private payload: Row | Row[] | null = null;
  private conflictColumns: string[] = [];
  private hasSelect = false;
  private singleMode: "none" | "single" | "maybeSingle" = "none";

  constructor(private readonly table: () => Row[]) {}

  select(): this {
    this.hasSelect = true;
    return this;
  }

  insert(payload: Row | Row[]): this {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.operation = "update";
    this.payload = payload;
    return this;
  }

  upsert(payload: Row | Row[], options?: { onConflict?: string }): this {
    this.operation = "upsert";
    this.payload = payload;
    this.conflictColumns = (options?.onConflict ?? "id").split(",").map((column) => column.trim());
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  neq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] !== value);
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orderSpec = { column, ascending: options?.ascending ?? true };
    return this;
  }

  limit(count: number): this {
    this.maxRows = count;
    return this;
  }

  single(): this {
    this.singleMode = "single";
    return this;
  }

  maybeSingle(): this {
    this.singleMode = "maybeSingle";
    return this;
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => filter(row));
  }

  private shapeMutation(rows: Row[]): QueryResult<unknown> {
    if (this.singleMode === "single") {
      if (!rows[0]) return { data: null, error: { message: "No rows returned" } };
      return { data: { ...rows[0] }, error: null };
    }
    if (this.singleMode === "maybeSingle") return { data: rows[0] ? { ...rows[0] } : null, error: null };
    if (this.hasSelect) return { data: rows.map((row) => ({ ...row })), error: null };
    return { data: null, error: null };
  }

  private execute(): QueryResult<unknown> {
    const rows = this.table();

    if (this.operation === "select") {
      let result = rows.filter((row) => this.matches(row));
      if (this.orderSpec) {
        const { column, ascending } = this.orderSpec;
        result = [...result].sort((left, right) => {
          const a = String(left[column] ?? "");
          const b = String(right[column] ?? "");
          return ascending ? a.localeCompare(b) : b.localeCompare(a);
        });
      }
      if (this.maxRows !== null) result = result.slice(0, this.maxRows);
      if (this.singleMode === "single") {
        if (!result[0]) return { data: null, error: { message: "No rows returned" } };
        return { data: { ...result[0] }, error: null };
      }
      if (this.singleMode === "maybeSingle") return { data: result[0] ? { ...result[0] } : null, error: null };
      return { data: result.map((row) => ({ ...row })), error: null };
    }

    if (this.operation === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const inserted: Row[] = [];
      for (const item of items) {
        if (item.id !== undefined && rows.some((row) => row.id === item.id)) {
          return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
        }
        const row: Row = { id: nextId(), ...item };
        rows.push(row);
        inserted.push({ ...row });
      }
      return this.shapeMutation(inserted);
    }

    if (this.operation === "update") {
      const updated = rows.filter((row) => this.matches(row));
      for (const row of updated) Object.assign(row, this.payload as Row);
      return this.shapeMutation(updated.map((row) => ({ ...row })));
    }

    // upsert
    const items = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
    const upserted: Row[] = [];
    for (const item of items) {
      const existing = rows.find((row) => this.conflictColumns.every((column) => row[column] === item[column]));
      if (existing) {
        Object.assign(existing, item);
        upserted.push({ ...existing });
      } else {
        const row: Row = { id: item.id ?? nextId(), ...item };
        rows.push(row);
        upserted.push({ ...row });
      }
    }
    return this.shapeMutation(upserted);
  }

  then<TResult1 = QueryResult<unknown>, TResult2 = never>(
    onFulfilled?: ((value: QueryResult<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
    onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onFulfilled, onRejected);
  }
}

/**
 * In-memory stand-in for a SupabaseClient (PostgREST query builder, Storage and
 * Auth). It models the provider boundary only; PostgreSQL RLS itself is verified
 * by migration inspection tests and a configured Supabase project.
 */
export function createFakeSupabase(seed: Record<string, Row[]> = {}): FakeSupabase {
  const tables = new Map<string, Row[]>();
  for (const [name, rows] of Object.entries(seed)) tables.set(name, rows.map((row) => ({ ...row })));
  const objects = new Map<string, string>();
  const invited: string[] = [];
  let currentUser: FakeUser | null = null;

  const table = (name: string): Row[] => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name) as Row[];
  };

  const client = {
    from: (name: string) => new FakeQueryBuilder(() => table(name)),
    storage: {
      from: () => ({
        upload: async (path: string, body: Blob, options?: { upsert?: boolean }) => {
          if (objects.has(path) && !options?.upsert) return { data: null, error: { statusCode: "409", message: "The resource already exists" } };
          objects.set(path, await body.text());
          return { data: { path }, error: null };
        },
        download: async (path: string) => {
          const content = objects.get(path);
          if (content === undefined) return { data: null, error: { message: "Object not found" } };
          return { data: new Blob([content], { type: "application/json" }), error: null };
        },
        remove: async (paths: string[]) => {
          for (const path of paths) objects.delete(path);
          return { data: [], error: null };
        },
      }),
    },
    auth: {
      getUser: async () => currentUser
        ? { data: { user: currentUser }, error: null }
        : { data: { user: null }, error: { message: "Auth session missing!" } },
      signOut: async () => ({ error: null }),
      admin: {
        inviteUserByEmail: async (email: string) => {
          invited.push(email);
          return { data: { user: { email } }, error: null };
        },
      },
    },
  };

  return {
    client,
    tables,
    objects,
    invited,
    setUser: (user: FakeUser | null) => { currentUser = user; },
  };
}
