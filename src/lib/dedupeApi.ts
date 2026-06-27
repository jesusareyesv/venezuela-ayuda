// Client for the deduplication review API (FastAPI/Swagger backend).
//
// Mental model:
//  - A *group* (GRP-xxxxx) is a connected cluster of person-records the system
//    thinks might relate. There are thousands of them.
//  - Inside a group are *records* (one reported person: name, age, location,
//    phone, photo, source text, folio).
//  - Records are linked by *relationships* of two kinds:
//      proposed_duplicate    -> "same person" (tied to a duplicate_cluster_id)
//      same_group_or_family  -> "related but different people"
//  - The reviewer's job per group: confirm true duplicates, reject false ones.
//
// All calls go straight from the browser to NEXT_PUBLIC_DEDUPE_API_URL.

export const DEDUPE_API_URL = (
  process.env.NEXT_PUBLIC_DEDUPE_API_URL ||
  "https://venezuela-terremoto-c4gafbfpc0dadpcj.eastus-01.azurewebsites.net"
).replace(/\/$/, "");

// ---- Datasets --------------------------------------------------------------
//
// The API now hosts several datasets. Each one is addressed by a *slug*:
// requests go to `/{slug}/api/...`. The contingency app's data lives in the
// "default" dataset (slug `terremotovenezuelaapp`), which the API also exposes
// at the un-prefixed legacy paths `/api/...`. We treat that slug as the
// sentinel for "use the legacy paths" so nothing about the original flow
// changes.
//
// There is no list-datasets endpoint, so the available datasets are configured
// via env (NEXT_PUBLIC_DEDUPE_DATASETS = "slug:Label,slug2:Label2"). When unset
// we expose only the default. The slug ALONE may also be given (label = slug).

export const DEFAULT_DATASET_SLUG = "terremotovenezuelaapp";

export interface DatasetOption {
  slug: string;
  label: string;
}

export function listDatasetOptions(): DatasetOption[] {
  const raw = process.env.NEXT_PUBLIC_DEDUPE_DATASETS?.trim();
  const def: DatasetOption = {
    slug: DEFAULT_DATASET_SLUG,
    label: "Terremoto Venezuela",
  };
  if (!raw) return [def];

  const parsed: DatasetOption[] = [];
  for (const entry of raw.split(",")) {
    const [slug, ...labelParts] = entry.split(":");
    const s = slug?.trim();
    if (!s) continue;
    parsed.push({ slug: s, label: labelParts.join(":").trim() || s });
  }
  if (!parsed.length) return [def];
  // Ensure the default is always selectable (and first) without duplicating it.
  if (!parsed.some((d) => d.slug === DEFAULT_DATASET_SLUG)) {
    parsed.unshift(def);
  }
  return parsed;
}

// Build the base path for a dataset. The default dataset uses the legacy
// un-prefixed paths; every other dataset is scoped under its slug.
function basePath(dataset?: string | null): string {
  if (!dataset || dataset === DEFAULT_DATASET_SLUG) return "";
  return `/${encodeURIComponent(dataset)}`;
}

// ---- Types (mirrors the OpenAPI schemas) ----------------------------------

export type RelationshipType = "proposed_duplicate" | "same_group_or_family" | string;
export type ManualStatus = "proposed" | "confirmed" | "rejected" | string;

export interface RecordSummary {
  record_id: string;
  group_id: string | null;
  duplicate_cluster_id: string | null;
  proposed_primary_record_id: string | null;
  duplicate_role: "primary" | "secondary" | string | null;
  relationship_bucket: string | null;
  person_name_raw: string | null;
  age: number | string | null;
  last_seen_location_raw: string | null;
  contact_phone_e164: number | string | null;
  source_text_raw: string | null;
  image_public_path: string | null;
  status: string | null;
  folio: string | null;
  manual_group_status: string | null;
  // Hospital / patient match fields (set when this report matched a hospital's
  // admitted-patient list — i.e. the person may have been found).
  source_profile: string | null;
  hospital_id: string | null;
  hospital_name: string | null;
  hospital_state: string | null;
  hospital_municipality: string | null;
  hospital_address: string | null;
  patient_condition: string | null;
  patient_notes: string | null;
  // Timestamps come back as epoch millis (number) or ISO strings; treat both.
  patient_admitted_at: number | string | null;
  patient_updated_at: number | string | null;
}

export interface RelationshipSummary {
  id: string;
  group_id: string | null;
  duplicate_cluster_id: string | null;
  relationship_type: RelationshipType;
  primary_record_id: string;
  secondary_record_id: string;
  primary_person_name_raw: string | null;
  secondary_person_name_raw: string | null;
  primary_age: number | string | null;
  secondary_age: number | string | null;
  primary_last_seen_location_raw: string | null;
  secondary_last_seen_location_raw: string | null;
  primary_contact_phone_e164: number | string | null;
  secondary_contact_phone_e164: number | string | null;
  name_score: number | null;
  location_score: number | null;
  phone_match: boolean | null;
  overall_score: number | null;
  family_group_reason: string | null;
  manual_status: ManualStatus | null;
  manual_reason: string | null;
  source: string | null;
}

export interface GroupSummary {
  group_id: string;
  record_count: number;
  duplicate_record_count: number;
  family_record_count: number;
  duplicate_cluster_count: number;
  // Whether any record in the group has been "found" (e.g. matched at a
  // hospital) and how many. Drives the queue badges/filters.
  has_found_record: boolean;
  found_record_count: number;
  has_hospital_match: boolean;
  hospital_match_count: number;
  sample_names: string[];
  sample_locations: string[];
  sample_phones: string[];
  primary_record_ids: string[];
}

// A hospital patient record (from a hospital's admitted-patient list).
export interface PacientSummary {
  pacient_id: string;
  group_id: string | null;
  person_name_raw: string | null;
  age: number | string | null;
  last_seen_location_raw: string | null;
  contact_phone_e164: number | string | null;
  source_text_raw: string | null;
  image_public_path: string | null;
  status: string | null;
  source_profile: string | null;
  hospital_id: string | null;
  hospital_name: string | null;
  hospital_state: string | null;
  hospital_municipality: string | null;
  hospital_address: string | null;
  patient_condition: string | null;
  patient_notes: string | null;
  // Timestamps come back as epoch millis (number) or ISO strings; treat both.
  patient_admitted_at: number | string | null;
  patient_updated_at: number | string | null;
  best_match_record_id: string | null;
  best_match_group_id: string | null;
  best_overall_score: number | null;
  match_count: number;
}

// A hospital patient matched to one of the group's reported records.
export interface PacientMatchSummary {
  pacient: PacientSummary;
  record: RecordSummary | null;
  relationship: RelationshipSummary;
}

export interface GroupDetail {
  group: GroupSummary;
  records: RecordSummary[];
  relationships: RelationshipSummary[];
}

export interface ListGroupsResponse {
  groups: GroupSummary[];
  total: number;
}

// ---- Low-level fetch -------------------------------------------------------

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${DEDUPE_API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.detail
        ? typeof body.detail === "string"
          ? body.detail
          : JSON.stringify(body.detail)
        : "";
    } catch {
      /* ignore non-JSON error bodies */
    }
    throw new Error(`API ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  // Some endpoints (downloads) may return no JSON body.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// ---- Endpoints -------------------------------------------------------------

export function listGroups(params: {
  search?: string;
  limit?: number;
  offset?: number;
  hospitalMatchesOnly?: boolean;
  foundOnly?: boolean;
  dataset?: string | null;
  signal?: AbortSignal;
}): Promise<ListGroupsResponse> {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  q.set("limit", String(params.limit ?? 50));
  q.set("offset", String(params.offset ?? 0));
  if (params.hospitalMatchesOnly) q.set("hospital_matches_only", "true");
  if (params.foundOnly) q.set("found_only", "true");
  return request<ListGroupsResponse>(
    `${basePath(params.dataset)}/api/groups?${q.toString()}`,
    { signal: params.signal },
  );
}

export function getGroup(
  groupId: string,
  opts?: { dataset?: string | null; signal?: AbortSignal },
): Promise<GroupDetail> {
  return request<GroupDetail>(
    `${basePath(opts?.dataset)}/api/groups/${encodeURIComponent(groupId)}`,
    { signal: opts?.signal },
  );
}

// Hospital patients matched to a group's reported records — i.e. evidence that
// someone in this group may have been found at a hospital.
export function getGroupPacients(
  groupId: string,
  opts?: { dataset?: string | null; signal?: AbortSignal },
): Promise<PacientMatchSummary[]> {
  return request<PacientMatchSummary[]>(
    `${basePath(opts?.dataset)}/api/groups/${encodeURIComponent(groupId)}/pacients`,
    { signal: opts?.signal },
  );
}

export function searchRecords(
  q: string,
  limit = 25,
  dataset?: string | null,
): Promise<RecordSummary[]> {
  const params = new URLSearchParams({ q, limit: String(limit) });
  return request<RecordSummary[]>(
    `${basePath(dataset)}/api/records/search?${params.toString()}`,
  );
}

// Confirm two records are the same person.
export function confirmDuplicate(
  body: {
    primary_record_id: string;
    secondary_record_id: string;
    group_id?: string | null;
  },
  dataset?: string | null,
): Promise<RelationshipSummary> {
  return request<RelationshipSummary>(`${basePath(dataset)}/api/duplicates`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// Reject a proposed duplicate (they are NOT the same person).
export function rejectDuplicate(
  body: {
    primary_record_id: string;
    secondary_record_id: string;
    reason?: string | null;
  },
  dataset?: string | null,
): Promise<RelationshipSummary> {
  return request<RelationshipSummary>(
    `${basePath(dataset)}/api/duplicates/reject`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

// Reject any relationship by its id (e.g. a same_group_or_family link).
export function rejectRelationship(
  body: {
    relationship_id: string;
    reason?: string | null;
  },
  dataset?: string | null,
): Promise<RelationshipSummary> {
  return request<RelationshipSummary>(
    `${basePath(dataset)}/api/relationships/reject`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

export function addGroupMember(
  groupId: string,
  recordId: string,
  dataset?: string | null,
): Promise<RecordSummary> {
  return request<RecordSummary>(
    `${basePath(dataset)}/api/groups/${encodeURIComponent(groupId)}/members`,
    { method: "POST", body: JSON.stringify({ record_id: recordId }) },
  );
}

export function removeGroupMember(
  groupId: string,
  recordId: string,
  dataset?: string | null,
): Promise<RecordSummary> {
  return request<RecordSummary>(
    `${basePath(dataset)}/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(recordId)}`,
    { method: "DELETE" },
  );
}

// ---- Helpers ---------------------------------------------------------------

export function formatPhone(phone: number | string | null | undefined): string | null {
  if (phone == null || phone === "") return null;
  // The API returns phones as floats/strings like 584123567129 or "584123567129.0".
  const digits = String(phone).replace(/\.0+$/, "").replace(/\D/g, "");
  if (!digits) return null;
  return `+${digits}`;
}

// Build the proposed-person clusters for a group's records. The API already
// pre-clusters: records sharing a duplicate_cluster_id are the "same person",
// and proposed_primary_record_id marks the keeper. Records with no cluster are
// treated as their own single-record person.
export interface PersonCluster {
  key: string; // cluster id, or the record id for singletons
  clusterId: string | null;
  primaryId: string | null;
  name: string; // best display name for the person
  records: RecordSummary[];
}

export function buildPersonClusters(records: RecordSummary[]): PersonCluster[] {
  const byCluster = new Map<string, RecordSummary[]>();
  const singletons: RecordSummary[] = [];

  for (const r of records) {
    if (r.duplicate_cluster_id) {
      const arr = byCluster.get(r.duplicate_cluster_id) ?? [];
      arr.push(r);
      byCluster.set(r.duplicate_cluster_id, arr);
    } else {
      singletons.push(r);
    }
  }

  const clusters: PersonCluster[] = [];
  for (const [clusterId, recs] of byCluster) {
    const primary =
      recs.find((r) => r.record_id === r.proposed_primary_record_id) ?? recs[0];
    clusters.push({
      key: clusterId,
      clusterId,
      primaryId: primary?.proposed_primary_record_id ?? primary?.record_id ?? null,
      name: primary?.person_name_raw || recs[0]?.person_name_raw || "Sin nombre",
      records: recs,
    });
  }
  for (const r of singletons) {
    clusters.push({
      key: r.record_id,
      clusterId: null,
      primaryId: r.record_id,
      name: r.person_name_raw || "Sin nombre",
      records: [r],
    });
  }
  return clusters;
}

// Commit a reviewed group: remove the records the reviewer marked as not
// belonging, then confirm the remaining duplicate clusters. Returns per-action
// results so the UI can surface partial failures.
export async function commitGroupReview(opts: {
  groupId: string;
  removedRecordIds: string[];
  clusters: PersonCluster[];
  dataset?: string | null;
}): Promise<{ removed: number; confirmed: number; errors: string[] }> {
  const errors: string[] = [];
  let removed = 0;
  let confirmed = 0;

  // 1) Remove records that don't belong.
  await Promise.all(
    opts.removedRecordIds.map(async (recordId) => {
      try {
        await removeGroupMember(opts.groupId, recordId, opts.dataset);
        removed += 1;
      } catch (e) {
        errors.push(`No se pudo quitar ${recordId}: ${msg(e)}`);
      }
    }),
  );

  const removedSet = new Set(opts.removedRecordIds);

  // 2) Confirm each surviving duplicate cluster (>=2 kept records = same person).
  await Promise.all(
    opts.clusters.map(async (cluster) => {
      if (!cluster.clusterId) return; // singletons need no confirmation
      const kept = cluster.records.filter((r) => !removedSet.has(r.record_id));
      const primary =
        kept.find((r) => r.record_id === cluster.primaryId) ?? kept[0];
      if (!primary || kept.length < 2) return;
      for (const r of kept) {
        if (r.record_id === primary.record_id) continue;
        try {
          await confirmDuplicate(
            {
              primary_record_id: primary.record_id,
              secondary_record_id: r.record_id,
              group_id: opts.groupId,
            },
            opts.dataset,
          );
          confirmed += 1;
        } catch (e) {
          errors.push(`No se pudo confirmar ${r.record_id}: ${msg(e)}`);
        }
      }
    }),
  );

  return { removed, confirmed, errors };
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : "error";
}

// Group the relationships by their semantic bucket so the UI can render
// "same person" pairs distinctly from "same family" pairs.
export function partitionRelationships(rels: RelationshipSummary[]) {
  const duplicates = rels.filter((r) => r.relationship_type === "proposed_duplicate");
  const family = rels.filter((r) => r.relationship_type === "same_group_or_family");
  const other = rels.filter(
    (r) =>
      r.relationship_type !== "proposed_duplicate" &&
      r.relationship_type !== "same_group_or_family",
  );
  return { duplicates, family, other };
}
