import { BRAND_CONFIG } from '../config/brand';
import type { AccentThemeId, AppAccessState, ExportHeaderStyle } from '../types';

export interface AccentThemePalette {
  id: AccentThemeId;
  label: string;
  desc: string;
  primaryHex: string;
  primaryDarkHex: string;
  accentHex: string;
  softHex: string;
  primaryRgb: [number, number, number];
  accentRgb: [number, number, number];
  softRgb: [number, number, number];
}

export const ACCENT_THEMES: AccentThemePalette[] = [
  {
    id: 'emerald',
    label: 'Zamrud Akademik',
    desc: 'Tenang & resmi (bawaan)',
    primaryHex: '#0D6A56',
    primaryDarkHex: '#074D38',
    accentHex: '#C9A227',
    softHex: '#F2F9F6',
    primaryRgb: [13, 106, 86],
    accentRgb: [201, 162, 39],
    softRgb: [242, 249, 246],
  },
  {
    id: 'ocean',
    label: 'Biru Samudra',
    desc: 'Jernih & modern',
    primaryHex: '#0B5E86',
    primaryDarkHex: '#073F5C',
    accentHex: '#D97706',
    softHex: '#F0F7FB',
    primaryRgb: [11, 94, 134],
    accentRgb: [217, 119, 6],
    softRgb: [240, 247, 251],
  },
  {
    id: 'slate',
    label: 'Slate Profesional',
    desc: 'Netral & elegan',
    primaryHex: '#334155',
    primaryDarkHex: '#1E293B',
    accentHex: '#0D9488',
    softHex: '#F3F5F8',
    primaryRgb: [51, 65, 85],
    accentRgb: [13, 148, 136],
    softRgb: [243, 245, 248],
  },
  {
    id: 'amber',
    label: 'Amber Hangat',
    desc: 'Ramah & berenergi',
    primaryHex: '#9A4E12',
    primaryDarkHex: '#6F3609',
    accentHex: '#0D6A56',
    softHex: '#FCF6EE',
    primaryRgb: [154, 78, 18],
    accentRgb: [13, 106, 86],
    softRgb: [252, 246, 238],
  },
];

export interface ExportHeaderStyleMeta {
  id: ExportHeaderStyle;
  label: string;
  desc: string;
}

export const EXPORT_HEADER_STYLES: ExportHeaderStyleMeta[] = [
  {
    id: 'classic',
    label: 'Klasik Ganda',
    desc: 'Garis kop ganda resmi dengan logo di kiri',
  },
  {
    id: 'minimal',
    label: 'Minimalis Modern',
    desc: 'Satu garis aksen tipis dan tata letak bersih',
  },
  {
    id: 'academic',
    label: 'Akademik Elegan',
    desc: 'Latar lembut membingkai identitas lembaga',
  },
];

export function getAccentPalette(id?: AccentThemeId): AccentThemePalette {
  return ACCENT_THEMES.find(t => t.id === id) || ACCENT_THEMES[0];
}

/**
 * Semua pengguna bersifat publik, gratis, dan langsung aktif dalam Mode Semi-Online
 * (penyimpanan lokal perangkat + Google Drive pribadi masing-masing pengguna).
 */
export function createDefaultAppAccess(): AppAccessState {
  return {
    mode: 'semi-online',
    linkedEmail: '',
    registeredAt: undefined,
    disclaimerAcceptedAt: undefined,
    knownAccounts: [],
    accentTheme: 'emerald',
    exportHeaderStyle: 'classic',
    hideBrandFooter: false,
  };
}

export function isValidEmailBasic(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Mode Semi-Online selalu aktif untuk seluruh pengguna (gratis & publik, tanpa aktivasi).
 */
export function isSemiOnlineActive(_appAccess?: Partial<AppAccessState> | null): boolean {
  return true;
}

/**
 * Seluruh pilihan tampilan (4 tema aksen, 3 gaya kop, opsi catatan kaki) terbuka gratis
 * bagi semua pengguna tanpa syarat donasi.
 */
export function isSupporterUnlocked(_appAccess?: Partial<AppAccessState> | null): boolean {
  return true;
}

/**
 * Mengikuti preferensi masing-masing pengguna secara bebas.
 */
export function shouldHideBrandFooter(appAccess?: Partial<AppAccessState> | null): boolean {
  return Boolean(appAccess?.hideBrandFooter);
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function buildDonationWhatsAppUrl(input: {
  adminWa: string;
  amount?: number;
  note?: string;
  appName?: string;
}): string {
  const digits = input.adminWa.replace(/\D/g, '');
  const waNumber = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  const appName = input.appName || BRAND_CONFIG.appName;
  const lines = [`Halo Admin ${appName},`];
  if (input.amount && input.amount > 0) {
    lines.push(`Saya ingin menyampaikan donasi sukarela sebesar ${formatRupiah(input.amount)}.`);
  } else {
    lines.push('Saya ingin menyapa dan menyampaikan masukan atau pesan untuk pengembang.');
  }
  if (input.note && input.note.trim()) {
    lines.push(`Pesan: ${input.note.trim()}`);
  }
  lines.push('Terima kasih.');
  const base = waNumber ? `https://wa.me/${waNumber}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(lines.join('\n'))}`;
}

const KNOWN_ACCOUNTS_STORAGE_KEY = 'eduspaceid_known_accounts_v1';

export function readKnownAccountsFromStorage(): { email: string; name?: string; lastLoginAt: string }[] {
  try {
    const raw = window.localStorage.getItem(KNOWN_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { email: string; name?: string; lastLoginAt: string } =>
          Boolean(item && typeof item === 'object' && typeof item.email === 'string' && isValidEmailBasic(item.email))
      )
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function upsertKnownAccount(
  existing: { email: string; name?: string; lastLoginAt: string }[] | undefined,
  email: string,
  name?: string
): { email: string; name?: string; lastLoginAt: string }[] {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name?.trim() || undefined;
  const merged = [...(existing || []), ...readKnownAccountsFromStorage()];
  const map = new Map<string, { email: string; name?: string; lastLoginAt: string }>();
  for (const item of merged) {
    const key = item.email.trim().toLowerCase();
    if (!isValidEmailBasic(key)) continue;
    if (!map.has(key)) {
      map.set(key, { email: key, name: item.name, lastLoginAt: item.lastLoginAt });
    }
  }
  const prev = map.get(cleanEmail);
  map.set(cleanEmail, {
    email: cleanEmail,
    name: cleanName || prev?.name,
    lastLoginAt: new Date().toISOString(),
  });
  const list = Array.from(map.values())
    .sort((a, b) => Date.parse(b.lastLoginAt || '0') - Date.parse(a.lastLoginAt || '0'))
    .slice(0, 10);
  try {
    window.localStorage.setItem(KNOWN_ACCOUNTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
  return list;
}
