export type Row = Record<string, unknown>;

export interface FakeUser {
  id: string;
  email: string;
  email_confirmed_at: string | null;
}

export interface QueryResult<T = unknown> {
  data: T | null;
  error: { message: string; code?: string; statusCode?: string } | null;
}

export interface FakeSupabase {
  client: unknown;
  tables: Map<string, Row[]>;
  objects: Map<string, string>;
  invited: string[];
  setUser(user: FakeUser | null): void;
}
