import logger from "@/lib/logger";
import { query } from "@/lib/db";

export const ALLOWED_LEAD_HOURS = [2, 24] as const;
export const ALLOWED_CHANNELS = ["email", "sms", "push"] as const;
export const ALLOWED_CATEGORIES = [
  "contribution_reminders",
  "payout_alerts",
  "chat_messages",
  "system_announcements",
] as const;

export type NotificationChannel = (typeof ALLOWED_CHANNELS)[number];
export type NotificationCategory = (typeof ALLOWED_CATEGORIES)[number];

export interface ReminderPreferences {
  enabled: boolean;
  leadHours: number[];
  channels: string[];
  /** Per-category opt-in flags. Missing entries fall back to DEFAULT_CATEGORY_PREFERENCES. */
  categories?: Record<NotificationCategory, boolean>;
}

export const DEFAULT_CATEGORY_PREFERENCES: Record<NotificationCategory, boolean> = {
  contribution_reminders: true,
  payout_alerts: true,
  chat_messages: true,
  system_announcements: true,
};

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  enabled: true,
  leadHours: [24, 2],
  channels: ["email", "sms"],
  categories: { ...DEFAULT_CATEGORY_PREFERENCES },
};

/** Fills in any missing category flags with their defaults. */
export function normalizeCategories(
  input?: Partial<Record<NotificationCategory, boolean>>
): Record<NotificationCategory, boolean> {
  const result = { ...DEFAULT_CATEGORY_PREFERENCES };
  if (!input) return result;
  for (const key of Object.keys(input)) {
    if (!(ALLOWED_CATEGORIES as readonly string[]).includes(key)) {
      throw new Error(`Unknown notification category: ${key}`);
    }
    const value = input[key as NotificationCategory];
    if (typeof value !== "boolean") {
      throw new Error(`Category ${key} must be a boolean`);
    }
    result[key as NotificationCategory] = value;
  }
  return result;
}

/** Normalises to a sorted, de-duplicated list; throws on values outside the allowed set. */
export function normalizePreferences(input: ReminderPreferences): ReminderPreferences {
  const leadHours = [...new Set(input.leadHours)].sort((a, b) => b - a);
  const channels = [...new Set(input.channels)].sort();
  if (leadHours.some((h) => !(ALLOWED_LEAD_HOURS as readonly number[]).includes(h))) {
    throw new Error("leadHours must only contain 2 or 24");
  }
  if (channels.some((c) => !(ALLOWED_CHANNELS as readonly string[]).includes(c))) {
    throw new Error("channels must only contain email, sms or push");
  }
  if (input.enabled && (leadHours.length === 0 || channels.length === 0)) {
    throw new Error("Enabled reminders need at least one lead time and one channel");
  }
  const categories = normalizeCategories(input.categories);
  return { enabled: input.enabled, leadHours, channels, categories };
}

export async function getReminderPreferences(userId: string): Promise<ReminderPreferences> {
  const { rows } = await query<ReminderPreferences>(
    `SELECT enabled, lead_hours AS "leadHours", channels, categories
       FROM reminder_preferences WHERE user_id = $1`,
    [userId]
  );
  const row = rows[0];
  if (!row) return { ...DEFAULT_REMINDER_PREFERENCES, categories: { ...DEFAULT_CATEGORY_PREFERENCES } };
  return {
    enabled: row.enabled,
    leadHours: row.leadHours,
    channels: row.channels,
    categories: normalizeCategories(row.categories),
  };
}

export async function saveReminderPreferences(userId: string, input: ReminderPreferences): Promise<ReminderPreferences> {
  const prefs = normalizePreferences(input);
  await query(
    `INSERT INTO reminder_preferences (user_id, enabled, lead_hours, channels, categories, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (user_id) DO UPDATE
       SET enabled = EXCLUDED.enabled, lead_hours = EXCLUDED.lead_hours,
           channels = EXCLUDED.channels, categories = EXCLUDED.categories,
           updated_at = NOW()`,
    [userId, prefs.enabled, prefs.leadHours, prefs.channels, prefs.categories]
  );
  return prefs;
}

/** Convenience helper for the settings page: toggles a single category and persists immediately. */
export async function setNotificationCategory(
  userId: string,
  category: NotificationCategory,
  enabled: boolean
): Promise<ReminderPreferences> {
  const current = await getReminderPreferences(userId);
  return saveReminderPreferences(userId, {
    ...current,
    categories: { ...normalizeCategories(current.categories), [category]: enabled },
  });
}

/** Convenience helper for the settings page: toggles a single channel and persists immediately. */
export async function setNotificationChannel(
  userId: string,
  channel: NotificationChannel,
  enabled: boolean
): Promise<ReminderPreferences> {
  const current = await getReminderPreferences(userId);
  const channels = new Set(current.channels);
  if (enabled) channels.add(channel);
  else channels.delete(channel);
  return saveReminderPreferences(userId, { ...current, channels: [...channels] });
}
