/**
 * Rule values and user facing text of Field Team mode. The Field screens use the wording of the
 * execution prompt (Dec 2026); the Admin pages keep their English wording.
 */
import type { SessionRole } from './types.ts';

export const FIELD_CFG = {
  sessionKey: 'falcon_session',
  queueKey: 'falcon_field_queue',
  inspectionKey: 'falcon.fieldInspections.v1',
  settingsKey: 'falcon.fieldSettings.v1',
  schemaVersion: 1,
  /** Inspection checklist. Staging has none yet: a proposal to confirm with the TM field team. */
  checklist: ['Roller terpasang lengkap', 'Kabel tidak rusak', 'Pole tegak dan stabil', 'Tidak ada jejak hewan baru'] as const,
  checklistMaxItems: 8,
  checklistItemMaxLength: 60,
  /** A forecast chance at or above this is a high risk zone; below it, a priority site. */
  highRiskChance: 0.4,
  /** How many forecast streets the AI assist shows. */
  insightCount: 3,
  /** Longest side of a stored photo, in pixels. */
  photoMaxSide: 1280,
  reasonMaxLength: 1000,
  noteMaxLength: 500,
  maxRollers: 50,
  maxLengthM: 5000,
  simulatedLatencyMs: 250,
  /** Where each role starts. */
  landing: { Admin: '/overview', Operator: '/overview', Field: '/field' } satisfies Record<SessionRole, string>,
} as const;

export const ROLE_OPTIONS: ReadonlyArray<{ role: SessionRole; label: string; description: string; isNew?: boolean }> = [
  { role: 'Admin', label: 'Admin', description: 'Semua menu, approval, pengaturan' },
  { role: 'Operator', label: 'Operator', description: 'Monitoring dan approval request' },
  { role: 'Field', label: 'Field Team', description: 'Buka tampilan mobile PWA', isNew: true },
];

export const ROLE_LABEL: Record<SessionRole, string> = { Admin: 'Admin', Operator: 'Operator', Field: 'Field Team' };

export const FIELD_MESSAGES = {
  switchForbidden: 'Akun ini tidak boleh mengganti role.',
  switchNote: 'Selama mode lain aktif, banner tampil di atas layar dengan tombol kembali ke Admin.',
  backToAdmin: 'Kembali ke Admin',
  pendingSync: 'Menunggu sinkron',
  offline: 'Offline. Aksi disimpan dan dikirim otomatis saat online.',
  photoRequired: 'Ambil foto bukti.',
  photoType: 'Foto harus JPG atau PNG.',
  locationRequired: 'Tunggu GPS atau pilih pole terdekat.',
  threatRequired: 'Pilih jenis threat.',
  threatNotAllowed: 'Role ini tidak bisa melaporkan threat tersebut.',
  levelRequired: 'Pilih tingkat risiko.',
  noteTooLong: 'Catatan maksimal 500 karakter.',
  eventRequired: 'Pilih event yang menunjukkan kebutuhan proteksi.',
  spanRequired: 'Pilih cable span.',
  reasonRequired: 'Tulis kenapa tempat ini butuh proteksi.',
  reasonTooLong: 'Alasan maksimal 1000 karakter.',
  itemsRequired: 'Isi Pass atau Issue untuk semua item.',
  issuePhotoRequired: 'Item Issue butuh foto.',
  rollersRequired: 'Isi jumlah roller, 1 atau lebih.',
  lengthRequired: 'Isi panjang terlindungi dalam meter.',
  photosRequired: 'Ambil foto sebelum dan sesudah.',
  notAvailable: 'Belum tersedia: Field Team mode butuh layanannya.',
  checklistEmpty: 'Every item needs text, and the checklist needs at least one item.',
  checklistTooMany: 'A checklist holds at most 8 items.',
  checklistItemTooLong: 'An item holds at most 60 characters.',
  checklistDuplicate: 'Each item can appear only once.',
  settingsForbidden: 'Only Admin can change Field Team settings.',
} as const;
