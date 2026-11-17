import { describe, expect, it } from "vitest";
import { createSampleData } from "../sample/seed";
import {
  fromClientInput,
  fromJobInput,
  fromMemberInput,
  fromOrganisationInput,
  fromTimeEntryInput,
  toClient,
  toJob,
  toMember,
  toOrganisation,
  toRunningTimer,
  toTimeEntry,
} from "./mappers";

/**
 * Round trips: domain object → database row → domain object must give back
 * exactly what we started with, for every record in the sample data. This
 * catches a misspelt or forgotten column.
 */
const data = createSampleData();
// Postgres's timestamp format, to check it's normalised back to "…Z".
const pg = (iso: string) => iso.replace(".000Z", "+00:00");

describe("mappers round-trip the sample data", () => {
  it("organisation", () => {
    const o = data.organisation;
    const row = {
      ...fromOrganisationInput(o),
      id: o.id,
      // numeric columns may come back as text
      hours_per_day: String(o.hoursPerDay),
      created_at: pg(o.createdAt),
    };
    expect(toOrganisation(row)).toEqual(o);
  });

  it.each(data.members)("member $name", (m) => {
    const row = {
      ...fromMemberInput(m),
      id: m.id,
      organisation_id: m.organisationId,
      active: m.active,
      created_at: pg(m.createdAt),
    };
    expect(toMember(row)).toEqual(m);
  });

  it.each(data.clients)("client $name", (c) => {
    const row = {
      ...fromClientInput(c),
      id: c.id,
      organisation_id: c.organisationId,
      archived: c.archived,
      created_at: pg(c.createdAt),
      updated_at: pg(c.updatedAt),
    };
    expect(toClient(row)).toEqual(c);
  });

  it.each(data.jobs)("job $name", (j) => {
    const row = {
      ...fromJobInput(j),
      id: j.id,
      organisation_id: j.organisationId,
      created_at: pg(j.createdAt),
      updated_at: pg(j.updatedAt),
    };
    expect(toJob(row)).toEqual(j);
  });

  it.each(data.timeEntries)("time entry $id", (e) => {
    const row = {
      ...fromTimeEntryInput(e),
      id: e.id,
      organisation_id: e.organisationId,
      created_at: pg(e.createdAt),
      updated_at: pg(e.updatedAt),
    };
    expect(toTimeEntry(row)).toEqual(e);
  });

  it("running timer", () => {
    expect(
      toRunningTimer({
        member_id: "mem_alex",
        organisation_id: "org_demo",
        job_id: "job_portal",
        description: "",
        started_at: "2026-11-17T02:15:00+00:00",
      }),
    ).toEqual({
      memberId: "mem_alex",
      organisationId: "org_demo",
      jobId: "job_portal",
      description: "",
      startedAt: "2026-11-17T02:15:00.000Z",
    });
  });
});
