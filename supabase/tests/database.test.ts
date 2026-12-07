/**
 * Tests for the database schema and its security rules (row-level security).
 *
 * Runs the real migration in PGlite, a full Postgres compiled to
 * WebAssembly, then acts as different logged-in users to prove that the
 * DATABASE refuses what it should, even if the app had a bug.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const dir = join(__dirname, "..");
const read = (path: string) => readFileSync(join(dir, path), "utf8");

// Fixed IDs for the logins.
const ALICE = "00000000-0000-4000-8000-00000000000a"; // owner, business A
const BEN = "00000000-0000-4000-8000-00000000000b"; // admin, business A
const CARA = "00000000-0000-4000-8000-00000000000c"; // member, business A
const OMAR = "00000000-0000-4000-8000-00000000000d"; // owner, business B

let db: PGlite;
let orgA: string;
let orgB: string;

/** Run SQL as a logged-in user (or logged out with null), like the API would. */
async function as<T>(
  userId: string | null,
  sql: string,
  params: unknown[] = [],
) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    userId ?? "",
  ]);
  await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

/** Run SQL as the database owner (bypasses RLS), for setup and checks. */
async function asOwner<T>(sql: string, params: unknown[] = []) {
  await db.exec("reset role");
  return (await db.query<T>(sql, params)).rows;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(read("tests/supabase-stub.sql"));
  for (const file of readdirSync(join(dir, "migrations")).sort()) {
    await db.exec(read(join("migrations", file)));
  }

  await asOwner(
    `insert into auth.users (id, email) values
       ($1, 'alice@a.test'), ($2, 'ben@a.test'), ($3, 'cara@a.test'), ($4, 'OMAR@b.test')`,
    [ALICE, BEN, CARA, OMAR],
  );

  // Sign-up: Alice and Omar each create a business.
  [{ id: orgA }] = await as<{ id: string }>(
    ALICE,
    "select public.create_organisation('Business A', 'Alice') as id",
  );
  [{ id: orgB }] = await as<{ id: string }>(
    OMAR,
    "select public.create_organisation('Business B', 'Omar') as id",
  );

  // Alice (owner) adds Ben as admin and Cara as member.
  await as(
    ALICE,
    `insert into public.members (organisation_id, user_id, name, email, role) values
       ($1, $2, 'Ben', 'ben@a.test', 'admin'), ($1, $3, 'Cara', 'cara@a.test', 'member')`,
    [orgA, BEN, CARA],
  );

  // Some business data in A, and a client in B.
  await as(
    ALICE,
    `insert into public.clients (id, organisation_id, name, currency)
       values ('10000000-0000-4000-8000-000000000001', $1, 'Client of A', 'NZD')`,
    [orgA],
  );
  await as(
    OMAR,
    `insert into public.clients (id, organisation_id, name, currency)
       values ('20000000-0000-4000-8000-000000000001', $1, 'Client of B', 'NZD')`,
    [orgB],
  );
});

const CLIENT_A = "10000000-0000-4000-8000-000000000001";
const CLIENT_B = "20000000-0000-4000-8000-000000000001";

describe("sign-up", () => {
  it("creates the business with the caller as owner, email lower-cased", async () => {
    const rows = await asOwner<{ role: string; email: string }>(
      "select role, email from public.members where user_id = $1",
      [OMAR],
    );
    expect(rows).toEqual([{ role: "owner", email: "omar@b.test" }]);
  });

  it("refuses a second business for the same login", async () => {
    await expect(
      as(ALICE, "select public.create_organisation('Another', 'Alice')"),
    ).rejects.toThrow(/already belongs to a business/);
  });

  it("can't be called while logged out", async () => {
    await expect(
      as(null, "select public.create_organisation('X', 'Y')"),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("isolation between businesses", () => {
  it("each business only sees its own rows", async () => {
    const seenByOmar = await as<{ name: string }>(
      OMAR,
      "select name from public.clients",
    );
    expect(seenByOmar.map((c) => c.name)).toEqual(["Client of B"]);
    expect(
      await as(OMAR, "select * from public.organisations where id = $1", [
        orgA,
      ]),
    ).toEqual([]);
    expect(
      await as(
        OMAR,
        "select * from public.members where organisation_id = $1",
        [orgA],
      ),
    ).toEqual([]);
  });

  it("can't insert into another business", async () => {
    await expect(
      as(
        OMAR,
        "insert into public.clients (organisation_id, name, currency) values ($1, 'Sneaky', 'NZD')",
        [orgA],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("can't change or delete another business's rows (they're invisible)", async () => {
    await as(OMAR, "update public.clients set name = 'Hacked' where id = $1", [
      CLIENT_A,
    ]);
    await as(OMAR, "delete from public.clients where id = $1", [CLIENT_A]);
    const [row] = await asOwner<{ name: string }>(
      "select name from public.clients where id = $1",
      [CLIENT_A],
    );
    expect(row.name).toBe("Client of A");
  });

  it("can't link a job to another business's client", async () => {
    await expect(
      as(
        OMAR,
        "insert into public.jobs (organisation_id, client_id, name, billing_type) values ($1, $2, 'Job', 'hourly')",
        [orgB, CLIENT_A],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("logged-out visitors can't read anything", async () => {
    await expect(as(null, "select * from public.clients")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("roles", () => {
  it("members can't change business settings", async () => {
    await as(
      CARA,
      "update public.organisations set name = 'Cara Ltd' where id = $1",
      [orgA],
    );
    const [org] = await asOwner<{ name: string }>(
      "select name from public.organisations where id = $1",
      [orgA],
    );
    expect(org.name).toBe("Business A");
  });

  it("admins can change business settings", async () => {
    await as(
      BEN,
      "update public.organisations set hours_per_day = 7.5 where id = $1",
      [orgA],
    );
    const [org] = await asOwner<{ hours_per_day: string }>(
      "select hours_per_day from public.organisations where id = $1",
      [orgA],
    );
    expect(Number(org.hours_per_day)).toBe(7.5);
  });

  it("members can't add members", async () => {
    await expect(
      as(
        CARA,
        "insert into public.members (organisation_id, name, email, role) values ($1, 'X', 'x@a.test', 'member')",
        [orgA],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("admins can't create owners or change the owner", async () => {
    await expect(
      as(
        BEN,
        "insert into public.members (organisation_id, name, email, role) values ($1, 'X', 'x@a.test', 'owner')",
        [orgA],
      ),
    ).rejects.toThrow(/row-level security/);
    await as(
      BEN,
      "update public.members set role = 'member' where user_id = $1",
      [ALICE],
    );
    const [alice] = await asOwner<{ role: string }>(
      "select role from public.members where user_id = $1",
      [ALICE],
    );
    expect(alice.role).toBe("owner");
    await expect(
      as(BEN, "update public.members set role = 'owner' where user_id = $1", [
        BEN,
      ]),
    ).rejects.toThrow(/row-level security/);
  });

  it("nobody can move a member to another login or business", async () => {
    await expect(
      as(ALICE, "update public.members set user_id = $1 where user_id = $2", [
        OMAR,
        CARA,
      ]),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("team safeguards", () => {
  it("the last active owner can't be demoted", async () => {
    await expect(
      as(ALICE, "update public.members set role = 'admin' where user_id = $1", [
        ALICE,
      ]),
    ).rejects.toThrow(/at least one active owner/);
  });

  it("nobody can deactivate themselves", async () => {
    await expect(
      as(BEN, "update public.members set active = false where user_id = $1", [
        BEN,
      ]),
    ).rejects.toThrow(/deactivate yourself/);
  });

  it("deactivated members see nothing", async () => {
    await as(
      ALICE,
      "update public.members set active = false where user_id = $1",
      [CARA],
    );
    expect(await as(CARA, "select * from public.clients")).toEqual([]);
    await as(
      ALICE,
      "update public.members set active = true where user_id = $1",
      [CARA],
    );
    expect(await as(CARA, "select * from public.clients")).toHaveLength(1);
  });
});

describe("time entries", () => {
  it("can't be logged against another business's member", async () => {
    await as(
      ALICE,
      `insert into public.jobs (id, organisation_id, client_id, name, billing_type)
       values ('30000000-0000-4000-8000-000000000001', $1, $2, 'Job A', 'hourly')`,
      [orgA, CLIENT_A],
    );
    const [omar] = await asOwner<{ id: string }>(
      "select id from public.members where user_id = $1",
      [OMAR],
    );
    await expect(
      as(
        ALICE,
        `insert into public.time_entries (organisation_id, job_id, member_id, date, duration_minutes, billing_type, rate_cents)
         values ($1, '30000000-0000-4000-8000-000000000001', $2, '2026-11-17', 60, 'hourly', 10000)`,
        [orgA, omar.id],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("enforce sensible values", async () => {
    const [cara] = await asOwner<{ id: string }>(
      "select id from public.members where user_id = $1",
      [CARA],
    );
    await expect(
      as(
        CARA,
        `insert into public.time_entries (organisation_id, job_id, member_id, date, duration_minutes, billing_type)
         values ($1, '30000000-0000-4000-8000-000000000001', $2, '2026-11-17', 0, 'hourly')`,
        [orgA, cara.id],
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("keep their unused client in B untouched by A", async () => {
    const rows = await asOwner("select * from public.clients where id = $1", [
      CLIENT_B,
    ]);
    expect(rows).toHaveLength(1);
  });
});

describe("mileage", () => {
  const JOB_A = "30000000-0000-4000-8000-000000000001"; // created above
  const memberId = async (userId: string) =>
    (
      await asOwner<{ id: string }>(
        "select id from public.members where user_id = $1",
        [userId],
      )
    )[0].id;

  it("trips can be logged, with or without a job", async () => {
    const cara = await memberId(CARA);
    await as(
      CARA,
      `insert into public.mileage_trips (organisation_id, member_id, job_id, date, start_odometer, end_odometer)
       values ($1, $2, $3, '2026-11-17', 1000, 1040), ($1, $2, null, '2026-11-18', 1040, 1050)`,
      [orgA, cara, JOB_A],
    );
    expect(
      await as(CARA, "select count(*)::int as n from public.mileage_trips"),
    ).toEqual([{ n: 2 }]);
    expect(
      await as(OMAR, "select count(*)::int as n from public.mileage_trips"),
    ).toEqual([{ n: 0 }]);
  });

  it("can't link a trip to another business's job or member", async () => {
    const omar = await memberId(OMAR);
    await expect(
      as(
        OMAR,
        `insert into public.mileage_trips (organisation_id, member_id, job_id, date, start_odometer, end_odometer)
         values ($1, $2, $3, '2026-11-17', 1, 2)`,
        [orgB, omar, JOB_A],
      ),
    ).rejects.toThrow(/foreign key/);
    await expect(
      as(
        ALICE,
        `insert into public.mileage_trips (organisation_id, member_id, date, start_odometer, end_odometer)
         values ($1, $2, '2026-11-17', 1, 2)`,
        [orgA, omar],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("refuses impossible readings", async () => {
    const cara = await memberId(CARA);
    for (const [start, end] of [
      [100, 100],
      [100, 90],
      [0, 5000],
    ]) {
      await expect(
        as(
          CARA,
          `insert into public.mileage_trips (organisation_id, member_id, date, start_odometer, end_odometer)
           values ($1, $2, '2026-11-17', $3, $4)`,
          [orgA, cara, start, end],
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it("logged-out visitors can't read mileage", async () => {
    await expect(
      as(null, "select * from public.mileage_trips"),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("open trips", () => {
  const memberId = async (userId: string) =>
    (
      await asOwner<{ id: string }>(
        "select id from public.members where user_id = $1",
        [userId],
      )
    )[0].id;

  it("one per member, replaced by upsert, private to the business", async () => {
    const cara = await memberId(CARA);
    const start = (odometer: number) =>
      as(
        CARA,
        `insert into public.open_trips (member_id, organisation_id, date, start_odometer, started_at)
         values ($1, $2, '2026-11-24', $3, now())
         on conflict (member_id) do update set start_odometer = excluded.start_odometer`,
        [cara, orgA, odometer],
      );
    await start(1000);
    await start(1200);
    expect(
      await as(CARA, "select start_odometer from public.open_trips"),
    ).toEqual([{ start_odometer: 1200 }]);
    expect(await as(OMAR, "select * from public.open_trips")).toEqual([]);
  });

  it("can't point at another business's job", async () => {
    const omar = await memberId(OMAR);
    await expect(
      as(
        OMAR,
        `insert into public.open_trips (member_id, organisation_id, job_id, date, start_odometer, started_at)
         values ($1, $2, '30000000-0000-4000-8000-000000000001', '2026-11-24', 5, now())`,
        [omar, orgB],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("logged-out visitors can't read open trips", async () => {
    await expect(as(null, "select * from public.open_trips")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("receipts", () => {
  const memberId = async (userId: string) =>
    (
      await asOwner<{ id: string }>(
        "select id from public.members where user_id = $1",
        [userId],
      )
    )[0].id;
  const addReceipt = (
    userId: string,
    org: string,
    member: string,
    folder: string,
  ) =>
    as(
      userId,
      `insert into public.receipts (organisation_id, member_id, date, image_path, thumb_path)
       values ($1, $2, '2026-11-27', $3 || '/r.jpg', $3 || '/r-thumb.jpg')`,
      [org, member, folder],
    );

  it("are private to the business", async () => {
    await addReceipt(CARA, orgA, await memberId(CARA), orgA);
    expect(
      await as(CARA, "select count(*)::int as n from public.receipts"),
    ).toEqual([{ n: 1 }]);
    expect(await as(OMAR, "select * from public.receipts")).toEqual([]);
  });

  it("must point at photos in the business's own folder", async () => {
    await expect(
      addReceipt(CARA, orgA, await memberId(CARA), orgB),
    ).rejects.toThrow(/check constraint/);
  });

  it("photos can only be stored in, and read from, your own folder", async () => {
    await as(
      ALICE,
      "insert into storage.objects (bucket_id, name) values ('receipts', $1 || '/a.jpg')",
      [orgA],
    );
    await expect(
      as(
        ALICE,
        "insert into storage.objects (bucket_id, name) values ('receipts', $1 || '/sneaky.jpg')",
        [orgB],
      ),
    ).rejects.toThrow(/row-level security/);
    expect(
      await as(
        OMAR,
        "select name from storage.objects where bucket_id = 'receipts'",
      ),
    ).toEqual([]);
    expect(
      await as(
        BEN,
        "select name from storage.objects where bucket_id = 'receipts'",
      ),
    ).toEqual([{ name: `${orgA}/a.jpg` }]);
  });

  it("photos can't be removed by another business", async () => {
    const removed = await as(
      OMAR,
      "delete from storage.objects where bucket_id = 'receipts' returning name",
    );
    expect(removed).toEqual([]);
  });

  it("the photo bucket is private and JPEG only", async () => {
    expect(
      await asOwner(
        "select public, allowed_mime_types from storage.buckets where id = 'receipts'",
      ),
    ).toEqual([{ public: false, allowed_mime_types: ["image/jpeg"] }]);
  });
});

describe("xero", () => {
  it("logged-in users can't read or write the connection (it holds Xero's keys)", async () => {
    await asOwner(
      `insert into public.xero_connections (organisation_id, tenant_id, connection_id, access_token, refresh_token, access_token_expires_at, connected_by)
       values ($1, 't', 'c', 'secret-access', 'secret-refresh', now(), $1)`,
      [orgA],
    );
    await expect(
      as(ALICE, "select * from public.xero_connections"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(
        ALICE,
        "update public.xero_connections set refresh_token = 'x' where organisation_id = $1",
        [orgA],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(null, "select * from public.xero_connections"),
    ).rejects.toThrow(/permission denied/);
  });

  it("each entry, and each job's fixed price, is recorded once", async () => {
    const JOB_A = "30000000-0000-4000-8000-000000000001";
    const [cara] = await asOwner<{ id: string }>(
      "select id from public.members where user_id = $1",
      [CARA],
    );
    const [entry] = await as<{ id: string }>(
      ALICE,
      `insert into public.time_entries (organisation_id, job_id, member_id, date, duration_minutes, billing_type, rate_cents)
       values ($1, $2, $3, '2026-12-06', 60, 'hourly', 10000) returning id`,
      [orgA, JOB_A, cara.id],
    );
    const record = (timeEntryId: string | null) =>
      as(
        ALICE,
        `insert into public.xero_exports (organisation_id, job_id, time_entry_id, invoice_id)
         values ($1, $2, $3, 'inv-1')`,
        [orgA, JOB_A, timeEntryId],
      );
    await record(entry.id);
    await expect(record(entry.id)).rejects.toThrow(/duplicate key/);
    await record(null);
    await expect(record(null)).rejects.toThrow(/duplicate key/);
    expect(await as(OMAR, "select * from public.xero_exports")).toEqual([]);
  });

  it("can't record another business's entry", async () => {
    const [entry] = await asOwner<{ id: string }>(
      `insert into public.time_entries (organisation_id, job_id, member_id, date, duration_minutes, billing_type, rate_cents)
       select $1, '30000000-0000-4000-8000-000000000001', id, '2026-12-06', 30, 'hourly', 10000
       from public.members where organisation_id = $1 limit 1
       returning id`,
      [orgA],
    );
    await as(
      OMAR,
      `insert into public.jobs (id, organisation_id, client_id, name, billing_type)
       values ('40000000-0000-4000-8000-000000000001', $1, $2, 'Job B', 'hourly')`,
      [orgB, CLIENT_B],
    );
    await expect(
      as(
        OMAR,
        `insert into public.xero_exports (organisation_id, job_id, time_entry_id, invoice_id)
         values ($1, '40000000-0000-4000-8000-000000000001', $2, 'inv-x')`,
        [orgB, entry.id],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("an entry's record goes when the entry is deleted", async () => {
    const [entry] = await asOwner<{ id: string }>(
      "select time_entry_id as id from public.xero_exports where time_entry_id is not null limit 1",
    );
    await as(ALICE, "delete from public.time_entries where id = $1", [
      entry.id,
    ]);
    expect(
      await asOwner(
        "select * from public.xero_exports where time_entry_id = $1",
        [entry.id],
      ),
    ).toEqual([]);
  });
});

describe("job parts", () => {
  const JOB_A = "30000000-0000-4000-8000-000000000001";
  const addPart = (userId: string, org: string, values: string) =>
    as(
      userId,
      `insert into public.job_parts (organisation_id, job_id, name, quantity, cost_cents, sell_cents, gst_rate_bps)
       values ${values}`,
      [org, JOB_A],
    );

  it("are private to the business, with prices defaulting to $0", async () => {
    await addPart(CARA, orgA, "($1, $2, 'Cable', 2.5, 0, 0, 1500)");
    const [row] = await as<{ quantity: string; cost_includes_gst: boolean }>(
      CARA,
      "select quantity, cost_includes_gst from public.job_parts",
    );
    expect(Number(row.quantity)).toBe(2.5);
    expect(row.cost_includes_gst).toBe(false);
    expect(await as(OMAR, "select * from public.job_parts")).toEqual([]);
  });

  it("can't be added to another business's job", async () => {
    await expect(
      addPart(OMAR, orgB, "($1, $2, 'Sneaky', 1, 0, 0, 1500)"),
    ).rejects.toThrow(/foreign key/);
  });

  it("refuse impossible values", async () => {
    for (const values of [
      "($1, $2, '', 1, 0, 0, 1500)",
      "($1, $2, 'Zero', 0, 0, 0, 1500)",
      "($1, $2, 'Negative', 1, -5, 0, 1500)",
      "($1, $2, 'Bad rate', 1, 0, 0, 20000)",
    ]) {
      await expect(addPart(CARA, orgA, values)).rejects.toThrow(
        /check constraint/,
      );
    }
  });
});
