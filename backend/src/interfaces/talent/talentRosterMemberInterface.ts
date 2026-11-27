import { ITimestamps } from '../shared/commonInterface';

/**
 * A jobseeker added to a company's talent roster.
 * Constraint: UNIQUE (roster_id, jobseeker_id) — no duplicate members.
 */
export interface ITalentRosterMember extends ITimestamps {
  id: string;
  roster_id: string;
  jobseeker_id: string;
  added_by: string;
  notes: string | null;
}

export interface ITalentRosterMemberCreation {
  roster_id: string;
  jobseeker_id: string;
  added_by: string;
  notes?: string | null;
}

/**
 * Member row enriched with the jobseeker's display labels so a roster reads
 * as people, not raw profile ids. Fields are null when the profile is gone.
 */
export interface ITalentRosterMemberView extends ITalentRosterMember {
  name: string | null;
  headline: string | null;
  profile_photo_url: string | null;
}
