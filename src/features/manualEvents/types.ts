/** Manual event types (TFV 358). A manual event is a normal event whose origin is manual. */
export type ManualLevel = 'Low' | 'Medium' | 'High';

/** One evidence file. `url` is a data URL for a photo, or a session object URL for a video. */
export interface EvidenceFile {
  name: string;
  type: string;
  size: number;
  url: string | null;
}

/** What the Create event form sends. */
export interface ManualEventInput {
  siteId: string;
  lat: number | null;
  lng: number | null;
  /** Ids of the fixed threat tags (TFV 333). The first one sets the threat page. */
  tagIds: string[];
  /** ISO times. */
  happenedAt: string;
  reportedAt: string;
  description: string;
  level: ManualLevel | null;
  acknowledge: boolean;
  photo: EvidenceFile | null;
  video: EvidenceFile | null;
  /** Set by the field app: the event shows the source Field report. */
  reportSource?: 'field_report';
}

export type ManualEventField = 'siteId' | 'location' | 'tagIds' | 'happenedAt' | 'reportedAt' | 'description' | 'level' | 'photo' | 'video';

/** The stored record. The event shape is built from it on every load. */
export interface ManualEventRecord {
  id: string;
  uuid: string;
  seq: number;
  siteId: string;
  lat: number;
  lng: number;
  tagIds: string[];
  happenedAt: string;
  reportedAt: string;
  description: string;
  level: ManualLevel;
  photo: EvidenceFile | null;
  video: EvidenceFile | null;
  createdBy: string;
  createdAt: string;
  reportSource?: 'field_report';
  /** The role in use when the event was created. */
  createdAsRole?: string;
}

export interface ManualEventsDocument {
  schemaVersion: number;
  records: ManualEventRecord[];
}
