import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';
import {
  InspectionAppliesTo,
  InspectionChecklistItem,
  InspectionDefectStatus,
  InspectionType,
  PaginatorMeta,
  PaginatorResponse,
  UserRole,
} from '@/types';

export const INSPECTION_VIEWER_ROLES: UserRole[] = [
  'owner',
  'manager',
  'supervisor',
  'accountant',
  'super_admin',
];

export const INSPECTION_TYPE_LABELS: Record<InspectionType, string> = {
  pre_trip: 'Pre-Trip',
  post_trip: 'Post-Trip',
  coupling_change: 'Coupling Change',
  workshop: 'Workshop',
};

export const APPLIES_TO_LABELS: Record<InspectionAppliesTo, string> = {
  head: 'Truck Head',
  coupling: 'Coupling',
  trailer: 'Trailer',
};

export const DEFECT_STATUS_LABELS: Record<InspectionDefectStatus, string> = {
  open: 'Open',
  in_repair: 'In Repair',
  fixed: 'Fixed',
  verified: 'Verified',
};

export const SELECT_CLASSES =
  'w-full h-10 px-3 rounded-lg border border-input bg-card text-sm text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50';

export const FILTER_SELECT_CLASSES =
  'w-full h-9 px-3 rounded-lg border border-input bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

export const TEXTAREA_CLASSES =
  'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary';

export function getApplicableItems(
  items: InspectionChecklistItem[],
  type: InspectionType,
  trailerId: number | null
): InspectionChecklistItem[] {
  return items
    .filter((item) => {
      if (type === 'coupling_change') {
        return item.applies_to === 'coupling' || item.applies_to === 'trailer';
      }
      if (item.applies_to === 'head') return true;
      return trailerId !== null;
    })
    .sort((a, b) => {
      if (a.applies_to !== b.applies_to) {
        const order: Record<InspectionAppliesTo, number> = { head: 0, coupling: 1, trailer: 2 };
        return order[a.applies_to] - order[b.applies_to];
      }
      return (a.sort_order ?? a.id) - (b.sort_order ?? b.id);
    });
}

export function normalizePaginator<T>(
  response?: PaginatorResponse<T> | null
): { items: T[]; meta: PaginatorMeta | null } {
  if (!response) return { items: [], meta: null };
  const meta: PaginatorMeta = response.meta ?? {
    current_page: response.current_page,
    last_page: response.last_page,
    per_page: response.per_page,
    total: response.total,
    from: response.from,
    to: response.to,
  };
  return { items: response.data ?? [], meta };
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.errors) {
      const details = Object.values(error.errors)
        .flat()
        .filter(Boolean)
        .slice(0, 4);
      if (details.length > 0) {
        return details.join(' ');
      }
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function createIdempotencyKey(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `insp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isDefectBlocking(defect: { severity: string; status: string; is_blocking?: boolean }): boolean {
  if (typeof defect.is_blocking === 'boolean') return defect.is_blocking;
  return defect.severity === 'critical' && ['open', 'in_repair', 'fixed'].includes(defect.status);
}

export function invalidateInspectionData(queryClient: QueryClient): Promise<unknown[]> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['truck'] }),
    queryClient.invalidateQueries({ queryKey: ['trucks'] }),
    queryClient.invalidateQueries({ queryKey: ['truck-inspections'] }),
    queryClient.invalidateQueries({ queryKey: ['inspection-detail'] }),
    queryClient.invalidateQueries({ queryKey: ['inspection-defects'] }),
    queryClient.invalidateQueries({ queryKey: ['inspection-alerts'] }),
    queryClient.invalidateQueries({ queryKey: ['inspections-checklist'] }),
    queryClient.invalidateQueries({ queryKey: ['inspection-checklist-items'] }),
  ]);
}
