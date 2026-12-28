'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, Loader2, Plus, RotateCcw, Save, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  InspectionAppliesTo,
  InspectionChecklistItem,
  InspectionSeverity,
} from '@/types';
import { AppliesToBadge, SeverityBadge } from '@/components/inspections/InspectionBadges';
import {
  APPLIES_TO_LABELS,
  SELECT_CLASSES,
  getApiErrorMessage,
} from '@/components/inspections/inspection-utils';

interface ItemDraft {
  applies_to: InspectionAppliesTo;
  label: string;
  severity: InspectionSeverity;
  photo_required: boolean;
  active: boolean;
  sort_order: string;
}

const GROUP_ORDER: InspectionAppliesTo[] = ['head', 'coupling', 'trailer'];

const GROUP_HINTS: Record<InspectionAppliesTo, string> = {
  head: 'Checked on pre-trip, post-trip, and workshop inspections.',
  coupling: 'Checked on coupling change (trailer swap) inspections.',
  trailer: 'Checked on coupling change inspections, and on other inspections when a trailer is selected.',
};

function parseSortOrder(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

function ChecklistItemRow({
  item,
  onSave,
  isSaving,
}: {
  item: InspectionChecklistItem;
  onSave: (itemId: number, draft: ItemDraft) => void;
  isSaving: boolean;
}) {
  const [draft, setDraft] = useState<ItemDraft>({
    applies_to: item.applies_to,
    label: item.label,
    severity: item.severity,
    photo_required: Boolean(item.photo_required),
    active: item.active !== false,
    sort_order: String(item.sort_order ?? 0),
  });

  const parsedSort = parseSortOrder(draft.sort_order);
  const originalSort = item.sort_order ?? 0;
  const dirty =
    draft.applies_to !== item.applies_to ||
    draft.label !== item.label ||
    draft.severity !== item.severity ||
    draft.photo_required !== Boolean(item.photo_required) ||
    draft.active !== (item.active !== false) ||
    (parsedSort !== null && parsedSort !== originalSort);

  const valid = draft.label.trim().length > 0 && draft.label.trim().length <= 255 && parsedSort !== null;

  const resetDraft = () => {
    setDraft({
      applies_to: item.applies_to,
      label: item.label,
      severity: item.severity,
      photo_required: Boolean(item.photo_required),
      active: item.active !== false,
      sort_order: String(originalSort),
    });
  };

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
        draft.active ? 'border-border bg-card' : 'border-border/60 bg-muted/40'
      } ${dirty ? 'ring-1 ring-primary/40' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <AppliesToBadge appliesTo={item.applies_to} />
        <SeverityBadge severity={item.severity} />
        {!draft.active && <Badge variant="outline">Inactive</Badge>}
        {dirty && <Badge variant="info">Unsaved changes</Badge>}
        <div className="ml-auto flex items-center gap-1.5">
          {dirty && (
            <Button type="button" variant="ghost" size="sm" onClick={resetDraft} disabled={isSaving}>
              <RotateCcw className="h-3.5 w-3.5 mr-1" />
              Reset
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!dirty || !valid || isSaving}
            onClick={() => {
              if (!valid || parsedSort === null) {
                toast.error('Label is required (max 255 characters) and sort order must be a non-negative integer.');
                return;
              }
              onSave(item.id, { ...draft, label: draft.label.trim() });
            }}
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
            Save
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-6 space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Label</label>
          <Input
            value={draft.label}
            onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
            maxLength={255}
            className="h-9 text-sm"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Sort order</label>
          <Input
            type="number"
            min={0}
            value={draft.sort_order}
            onChange={(e) => setDraft((d) => ({ ...d, sort_order: e.target.value }))}
            className="h-9 text-sm"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Scope</label>
          <select
            value={draft.applies_to}
            onChange={(e) => setDraft((d) => ({ ...d, applies_to: e.target.value as InspectionAppliesTo }))}
            className="w-full h-9 px-2 rounded-lg border border-input bg-card text-xs"
          >
            {GROUP_ORDER.map((scope) => (
              <option key={scope} value={scope}>
                {APPLIES_TO_LABELS[scope]}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2 space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Severity</label>
          <select
            value={draft.severity}
            onChange={(e) => setDraft((d) => ({ ...d, severity: e.target.value as InspectionSeverity }))}
            className="w-full h-9 px-2 rounded-lg border border-input bg-card text-xs"
          >
            <option value="critical">Critical</option>
            <option value="minor">Minor</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-5 text-xs text-foreground">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={draft.photo_required}
            onChange={(e) => setDraft((d) => ({ ...d, photo_required: e.target.checked }))}
            className="h-3.5 w-3.5 accent-primary rounded"
          />
          Photo required for Pass (and non-NA results)
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(e) => setDraft((d) => ({ ...d, active: e.target.checked }))}
            className="h-3.5 w-3.5 accent-primary rounded"
          />
          Active (included in new inspections)
        </label>
      </div>
    </div>
  );
}

export default function InspectionChecklistAdminPage() {
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const isOwnerRole = user?.role === 'owner';

  const [newItem, setNewItem] = useState<{
    applies_to: InspectionAppliesTo;
    label: string;
    severity: InspectionSeverity;
    photo_required: boolean;
    active: boolean;
    sort_order: string;
  }>({
    applies_to: 'head',
    label: '',
    severity: 'minor',
    photo_required: false,
    active: true,
    sort_order: '',
  });
  const [savingItemId, setSavingItemId] = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<{ data: InspectionChecklistItem[] }>({
    queryKey: ['inspection-checklist-items', 'manage'],
    queryFn: () => api.get<{ data: InspectionChecklistItem[] }>('/inspection-checklist-items'),
    enabled: isOwnerRole,
  });

  const items = data?.data ?? [];
  const hasOrgItems = items.some((i) => i.organization_id !== null && i.organization_id !== undefined);

  const invalidateChecklist = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['inspection-checklist-items'] }),
      queryClient.invalidateQueries({ queryKey: ['inspections-checklist'] }),
    ]);
  };

  const updateMutation = useMutation({
    mutationFn: ({ itemId, draft }: { itemId: number; draft: ItemDraft }) =>
      api.patch<{ message?: string }>(`/inspection-checklist-items/${itemId}`, {
        applies_to: draft.applies_to,
        label: draft.label,
        severity: draft.severity,
        photo_required: draft.photo_required,
        active: draft.active,
        sort_order: parseSortOrder(draft.sort_order) ?? 0,
      }),
    onSuccess: async (res) => {
      toast.success(res.message || 'Checklist item updated.');
      await invalidateChecklist();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to update checklist item.'));
    },
    onSettled: () => {
      setSavingItemId(null);
    },
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const suggestedSort = nextSortOrderFor(newItem.applies_to);
      const sortOrder = parseSortOrder(newItem.sort_order) ?? suggestedSort;
      return api.post<{ message?: string }>('/inspection-checklist-items', {
        applies_to: newItem.applies_to,
        label: newItem.label.trim(),
        severity: newItem.severity,
        photo_required: newItem.photo_required,
        active: newItem.active,
        sort_order: sortOrder,
      });
    },
    onSuccess: async (res) => {
      toast.success(res.message || 'Checklist item created.');
      setNewItem((prev) => ({ ...prev, label: '', sort_order: '' }));
      await invalidateChecklist();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to create checklist item.'));
    },
  });

  const nextSortOrderFor = (scope: InspectionAppliesTo): number => {
    const scopeItems = items.filter((i) => i.applies_to === scope);
    if (scopeItems.length === 0) return 10;
    const maxSort = Math.max(...scopeItems.map((i) => i.sort_order ?? 0));
    return Math.ceil((maxSort + 1) / 10) * 10;
  };

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!isOwnerRole) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Inspection Checklist Template"
          backHref="/inspections"
          backLabel="Back to Inspections"
          breadcrumbs={[
            { label: 'Fleet' },
            { label: 'Inspections', href: '/inspections' },
            { label: 'Checklist Template' },
          ]}
        />
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <ShieldAlert className="h-8 w-8 text-muted-foreground mx-auto" />
            <p className="text-sm font-semibold text-foreground">Owner access required</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Checklist templates are managed by the organization owner role only — not managers, supervisors, or super
              admins.
            </p>
            <Button variant="outline" size="sm" asChild>
              <Link href="/inspections">Back to Inspections</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sortedItems = [...items].sort((a, b) => {
    const scopeDiff = GROUP_ORDER.indexOf(a.applies_to) - GROUP_ORDER.indexOf(b.applies_to);
    if (scopeDiff !== 0) return scopeDiff;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inspection Checklist Template"
        description="Configure the pass/fail checklist items used when supervisors record new inspections."
        backHref="/inspections"
        backLabel="Back to Inspections"
        breadcrumbs={[
          { label: 'Fleet' },
          { label: 'Inspections', href: '/inspections' },
          { label: 'Checklist Template' },
        ]}
      />

      <div
        className={`rounded-xl border px-4 py-3 flex items-start gap-3 text-xs sm:text-sm ${
          hasOrgItems
            ? 'border-info/30 bg-info-bg/20'
            : 'border-warning/40 bg-warning-bg/30'
        }`}
      >
        <Info className={`h-5 w-5 shrink-0 mt-0.5 ${hasOrgItems ? 'text-info' : 'text-warning'}`} />
        <div className="space-y-1">
          {hasOrgItems ? (
            <>
              <p className="font-semibold text-foreground">Using your organization&apos;s checklist</p>
              <p className="text-muted-foreground">
                Changes apply only to future inspections submitted after saving. Inspections already recorded keep their
                original item labels and severity snapshots.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-foreground">Viewing the standard HaulTrack template</p>
              <p className="text-muted-foreground">
                Your first save or new item automatically creates your organization&apos;s own copy of all {items.length}{' '}
                standard items and applies your change to it. The standard template is never modified.
              </p>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Custom Checklist Item</CardTitle>
          <CardDescription>
            Custom items are added to your organization&apos;s checklist. Set Critical only for safety or roadworthiness
            items that must block dispatch when failed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5 space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Label</label>
              <Input
                value={newItem.label}
                onChange={(e) => setNewItem((prev) => ({ ...prev, label: e.target.value }))}
                placeholder="e.g. Refrigerator unit belt tension"
                maxLength={255}
              />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Scope</label>
              <select
                value={newItem.applies_to}
                onChange={(e) =>
                  setNewItem((prev) => ({ ...prev, applies_to: e.target.value as InspectionAppliesTo }))
                }
                className={SELECT_CLASSES}
              >
                {GROUP_ORDER.map((scope) => (
                  <option key={scope} value={scope}>
                    {APPLIES_TO_LABELS[scope]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Severity</label>
              <select
                value={newItem.severity}
                onChange={(e) =>
                  setNewItem((prev) => ({ ...prev, severity: e.target.value as InspectionSeverity }))
                }
                className={SELECT_CLASSES}
              >
                <option value="minor">Minor</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="sm:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Sort Order <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                type="number"
                min={0}
                value={newItem.sort_order}
                onChange={(e) => setNewItem((prev) => ({ ...prev, sort_order: e.target.value }))}
                placeholder={`Default: ${nextSortOrderFor(newItem.applies_to)}`}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-5 text-xs text-foreground">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newItem.photo_required}
                  onChange={(e) => setNewItem((prev) => ({ ...prev, photo_required: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-primary rounded"
                />
                Photo required for Pass
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newItem.active}
                  onChange={(e) => setNewItem((prev) => ({ ...prev, active: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-primary rounded"
                />
                Active immediately
              </label>
            </div>
            <Button
              type="button"
              disabled={newItem.label.trim().length === 0 || createMutation.isPending}
              onClick={() => {
                if (newItem.sort_order.trim() !== '' && parseSortOrder(newItem.sort_order) === null) {
                  toast.error('Sort order must be a non-negative whole number.');
                  return;
                }
                createMutation.mutate();
              }}
            >
              {createMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Plus className="h-4 w-4 mr-2" />
              )}
              Add Item
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
          Failed to load checklist items.{' '}
          <button type="button" onClick={() => refetch()} className="underline font-semibold ml-1">
            Retry
          </button>
        </div>
      ) : (
        GROUP_ORDER.map((scope) => {
          const groupItems = sortedItems.filter((i) => i.applies_to === scope);
          return (
            <Card key={scope}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">{APPLIES_TO_LABELS[scope]} Checklist</CardTitle>
                  <Badge variant="secondary">{groupItems.length} item(s)</Badge>
                </div>
                <CardDescription>{GROUP_HINTS[scope]}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {groupItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    No items in this group yet.
                  </p>
                ) : (
                  groupItems.map((item) => (
                    <ChecklistItemRow
                      key={`${item.id}-${item.applies_to}-${item.label}-${item.severity}-${item.photo_required}-${item.active}-${item.sort_order}`}
                      item={item}
                      isSaving={savingItemId === item.id && updateMutation.isPending}
                      onSave={(itemId, draft) => {
                        setSavingItemId(itemId);
                        updateMutation.mutate({ itemId, draft });
                      }}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
