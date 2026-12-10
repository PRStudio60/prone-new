import { useCallback } from 'react';
import { CategoryId, VideoCategoryId, ViewMode } from '../types/video';

export type AnalyticsEventName =
  | 'video_preview_start'
  | 'video_preview_stop'
  | 'video_theater_open'
  | 'video_like_toggle'
  | 'video_bookmark_toggle'
  | 'video_share'
  | 'video_cta_click'
  | 'video_support_click'
  | 'video_report_open'
  | 'video_report_submit'
  | 'video_post_submit'
  | 'search_query'
  | 'category_select'
  | 'hashtag_select'
  | 'view_mode_change'
  | 'feedback_open'
  | 'feedback_submit'
  | 'welcome_guide_dismiss';

export type AnalyticsPrimitive = string | number | boolean | null | undefined;

export interface AnalyticsEventPayload {
  videoId?: string;
  category?: CategoryId | VideoCategoryId;
  viewMode?: ViewMode;
  properties?: Record<string, AnalyticsPrimitive>;
}

export interface AnalyticsEventRecord {
  id: string;
  name: AnalyticsEventName;
  timestamp: number;
  videoId?: string;
  category?: CategoryId | VideoCategoryId;
  viewMode?: ViewMode;
  properties: Record<string, AnalyticsPrimitive>;
}

export type AnalyticsSink = (event: AnalyticsEventRecord) => void;

const ANALYTICS_STORAGE_KEY = 'prone-analytics-events-v1';
const MAX_STORED_EVENTS = 200;

let inMemoryEventBuffer: AnalyticsEventRecord[] = [];
const customSinks = new Set<AnalyticsSink>();

function persistEventsSafely(events: AnalyticsEventRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function hydrateEventsFromStorage(): AnalyticsEventRecord[] {
  if (inMemoryEventBuffer.length > 0) return inMemoryEventBuffer;
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ANALYTICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AnalyticsEventRecord[];
    if (Array.isArray(parsed)) {
      inMemoryEventBuffer = parsed.slice(0, MAX_STORED_EVENTS);
      return inMemoryEventBuffer;
    }
  } catch {
    // Ignore parse/storage errors
  }
  return [];
}

/**
 * Registers an external analytics/ad/payment SDK adapter without coupling UI components.
 * Returns an unsubscribe function.
 */
export function registerAnalyticsSink(sink: AnalyticsSink): () => void {
  customSinks.add(sink);
  return () => {
    customSinks.delete(sink);
  };
}

/**
 * Centralized event tracking helper.
 * Safely logs to in-memory buffer, localStorage, dev console, and any registered external sinks.
 */
export function trackEvent(
  name: AnalyticsEventName,
  payload: AnalyticsEventPayload = {}
): AnalyticsEventRecord {
  const record: AnalyticsEventRecord = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    timestamp: Date.now(),
    videoId: payload.videoId,
    category: payload.category,
    viewMode: payload.viewMode,
    properties: payload.properties ?? {},
  };

  const existing = hydrateEventsFromStorage();
  inMemoryEventBuffer = [record, ...existing].slice(0, MAX_STORED_EVENTS);
  persistEventsSafely(inMemoryEventBuffer);

  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    console.debug('[PROne Analytics]', record.name, {
      videoId: record.videoId,
      category: record.category,
      viewMode: record.viewMode,
      ...record.properties,
    });
  }

  for (const sink of customSinks) {
    try {
      sink(record);
    } catch {
      // Never let external analytics SDK failures break app interactions
    }
  }

  return record;
}

export function getTrackedEvents(): AnalyticsEventRecord[] {
  return [...hydrateEventsFromStorage()];
}

export function clearTrackedEvents(): void {
  inMemoryEventBuffer = [];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ANALYTICS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

/**
 * React hook wrapper for consistent component-level event tracking.
 */
export function useTrackEvent() {
  return useCallback(
    (name: AnalyticsEventName, payload?: AnalyticsEventPayload) => trackEvent(name, payload),
    []
  );
}
