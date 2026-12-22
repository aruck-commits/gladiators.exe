import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (relativePath: string): string => readFileSync(path.join(root, relativePath), "utf8");

function walk(relativeDir: string): string[] {
  const absolute = path.join(root, relativeDir);
  const entries: string[] = [];
  for (const name of readdirSync(absolute)) {
    const child = path.join(absolute, name);
    if (statSync(child).isDirectory()) entries.push(...walk(path.join(relativeDir, name)));
    else entries.push(path.join(relativeDir, name).replace(/\\/gu, "/"));
  }
  return entries;
}

const sourceFiles = walk("src");
const sharingServerFiles = sourceFiles.filter((file) => file.startsWith("src/lib/sharing/") || file.startsWith("src/app/api/"));
const migration = read("supabase/migrations/202612210001_secure_sharing.sql");

describe("database schema and RLS policy safeguards", () => {
  it("stores only encrypted metadata and object references in the shares table", () => {
    const sharesTable = migration.slice(migration.indexOf("create table if not exists public.shares"), migration.indexOf("create table if not exists public.share_recipients"));
    expect(sharesTable).toContain("encrypted_metadata jsonb not null");
    expect(sharesTable).toContain("object_path text not null unique");
    for (const forbidden of ["document_content", "plaintext", "raw_key", "share_key", "password_hash"]) {
      expect(sharesTable.toLowerCase()).not.toContain(forbidden);
    }
  });

  it("never defines plaintext document or key columns anywhere in the migration", () => {
    expect(migration).not.toMatch(/\b(plaintext|document_body|raw_key|master_key)\b/iu);
    expect(migration).toContain("encrypted_content jsonb not null");
    expect(migration).toContain("wrapper jsonb not null");
  });

  it("enables row level security on every sharing table without permissive bypass policies", () => {
    for (const table of ["shares", "share_recipients", "share_key_wrappers", "share_events", "share_comments", "share_versions"]) {
      expect(migration).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(migration).not.toMatch(/using\s*\(\s*true\s*\)/iu);
    expect(migration).not.toMatch(/with check\s*\(\s*true\s*\)/iu);
  });

  it("requires owner identity or an active allowlisted recipient in policies", () => {
    expect(migration).toContain("owner_id = auth.uid()");
    expect(migration).toContain("invitation_status <> 'revoked'");
    expect(migration).toContain("auth.jwt()->>'email'");
    expect(migration).toContain("in ('COMMENTER', 'EDITOR')");
  });

  it("creates the storage bucket as private", () => {
    expect(migration).toContain("insert into storage.buckets (id, name, public) values ('dpriv-shares', 'dpriv-shares', false)");
    expect(migration).toContain("on conflict (id) do update set public = false");
  });
});

describe("client and server boundary", () => {
  it("marks the Supabase server adapter as server-only", () => {
    expect(read("src/lib/sharing/supabase.ts").startsWith('import "server-only";')).toBe(true);
    expect(read("src/lib/sharing/rate-limit.ts")).toContain('from "node:crypto"');
  });

  it("never references service-role credentials or server adapters in client components", () => {
    const clientFiles = sourceFiles.filter((file) => /^\s*["']use client["'];/u.test(read(file)));
    expect(clientFiles.length).toBeGreaterThan(5);
    for (const file of clientFiles) {
      const content = read(file);
      expect(content, file).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
      expect(content, file).not.toContain("serviceRoleKey");
      expect(content, file).not.toContain("getAdminClient");
      expect(content, file).not.toContain("@supabase/supabase-js");
      expect(content, file).not.toMatch(/from ["']@\/lib\/sharing\/supabase["']/u);
    }
  });

  it("does not place the service-role key in public env variables or in real secrets in .env.example", () => {
    const example = read(".env.example");
    expect(example).toContain("NEXT_PUBLIC_SUPABASE_URL=");
    expect(example).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY=");
    expect(example).toContain("SUPABASE_SERVICE_ROLE_KEY=");
    expect(example).not.toContain("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY");
    expect(example).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/u);
    for (const file of sourceFiles) {
      expect(read(file), file).not.toContain("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY");
    }
  });
});

describe("secret handling, logging and rendering", () => {
  it("never logs from sharing server code", () => {
    expect(sharingServerFiles.length).toBeGreaterThan(10);
    for (const file of sharingServerFiles) {
      expect(read(file), file).not.toMatch(/console\.(log|debug|info|warn|error)\s*\(/u);
    }
  });

  it("keeps secret-link keys in URL fragments and never in query parameters", () => {
    const crypto = read("src/lib/sharing/share-crypto.ts");
    expect(crypto).toContain("return `#key=${encodeBase64Url(rawKey)}`;");
    expect(crypto).not.toMatch(/[?&]key=/u);
    const client = read("src/lib/sharing/client.ts");
    expect(client).toContain("/shared/${shareId}${fragment}");
    expect(client).not.toMatch(/[?&]key=/u);
    const viewer = read("src/features/sharing/SharedViewer.tsx");
    expect(viewer).toContain("window.history.replaceState(null, \"\", window.location.pathname)");
    expect(viewer).not.toMatch(/location\.search/u);
  });

  it("never injects document or comment content as HTML", () => {
    for (const file of sourceFiles) {
      expect(read(file), file).not.toMatch(/dangerouslySetInnerHTML\s*=/u);
    }
  });

  it("uses server-mediated object reads instead of public or signed storage URLs", () => {
    const server = read("src/lib/sharing/server.ts");
    expect(server).toContain('export const SHARE_BUCKET = "dpriv-shares"');
    expect(server).toContain("const OBJECT_PATH_PATTERN =");
    for (const file of sourceFiles) {
      const content = read(file);
      expect(content, file).not.toContain("getPublicUrl");
      expect(content, file).not.toContain("createSignedUrl");
    }
  });
});

describe("HTTP security headers", () => {
  it("sets strict referrer, framing, nosniff and CSP headers", () => {
    const config = read("next.config.ts");
    expect(config).toContain('"Referrer-Policy", value: "no-referrer"');
    expect(config).toContain('"X-Content-Type-Options", value: "nosniff"');
    expect(config).toContain('"X-Frame-Options", value: "DENY"');
    expect(config).toContain("Content-Security-Policy");
    expect(config).toContain("buildContentSecurityPolicy");
  });

  it("keeps production CSP strict while allowing PaddleOCR runtime eval and Next dev tooling", async () => {
    const { buildContentSecurityPolicy } = await import("../../src/lib/security/csp");
    const production = buildContentSecurityPolicy(false);
    const development = buildContentSecurityPolicy(true);

    expect(production).toContain("default-src 'self'");
    expect(production).toContain("frame-ancestors 'none'");
    expect(production).toContain("object-src 'none'");
    // 'unsafe-eval' is REQUIRED in production: PaddleOCR (Scan & Digitize)
    // evaluates its model bootstrap at runtime, and without it the browser
    // blocks OCR with a CSP violation. This is a documented tradeoff — the
    // rest of the policy stays same-origin strict.
    expect(production).toContain("'unsafe-eval'");
    expect(development).toContain("'unsafe-eval'");
    expect(development).toContain("object-src 'none'");
  });
});
