'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Card, CardContent } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { api, openProtectedFile } from '@/lib/api';
import { formatDateTime, formatKES } from '@/lib/formatters';
import {
  InspectionDefect,
  InspectionDefectStatus,
  PaginatorResponse,
  Truck,
} from '@/types';
import { useAuth } from '@/components/providers/AuthProvider';
import { DefectStatusBadge, SeverityBadge } from './InspectionBadges';
import {
  DEFECT_STATUS_LABELS,
  FILTER_SELECT_CLASSES,
  TEXTAREA_CLASSES,
  getApiErrorMessage,
  invalidateInspectionData,
  isDefectBlocking,
  normalizePaginator,
} from './inspection-utils';

interface InspectionDefectsSectionProps {
  truck?: Truck | null;
  onViewInspection: (id: number) => void;
}

const TRANSITIONS: Record<InspectionDefectStatus, { status: InspectionDefectStatus; label: string; variant: 'default' | 'outline' | 'secondary' | 'destructive' }[]> = {
  open: [
    { status: 'in_repair', label: 'Start Repair', variant: 'secondary' },
    { status: 'fixed', label: 'Mark Fixed', variant: 'default' },
  ],
  in_repair: [
    { status: 'open', label: 'Reopen', variant: 'outline' },
    { status: 'fixed', label: 'Mark Fixed', variant: 'default' },
  ],
  fixed: [
    { status: 'in_repair', label: 'Back to In Repair', variant: 'secondary' },
    { status: 'open', label: 'Reopen', variant: 'outline' },
  ],
  verified: [],
};

export function InspectionDefectsSection({ truck, onViewInspection }: InspectionDefectsSectionProps) {
  const queryClient = useQueryClient();
  const { user, isSupervisor } = useAuth();
  const role = user?.role ?? '';

  const canUpdateDefect = ['owner', 'manager', 'supervisor', 'super_admin'].includes(role);
  const canEditCost = ['owner', 'manager', 'super_admin'].includes(role);
  const canVerifyDefect = ['owner', 'manager'].includes(role);

  const [selectedTruckId, setSelectedTruckId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [appliesToFilter, setAppliesToFilter] = useState('all');
  const [blockingOnly, setBlockingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [openingPhotoId, setOpeningPhotoId] = useState<number | null>(null);

  const { data: trucksData } = useQuery<PaginatorResponse<Truck>>({
    queryKey: ['trucks', 'inspection-filter'],
    queryFn: () => api.get<PaginatorResponse<Truck>>('/trucks', { per_page: 100, sort: 'reg_number' }),
    enabled: !truck,
    staleTime: 60_000,
  });
  const truckOptions = normalizePaginator(trucksData).items;
  const effectiveTruckId = truck
    ? truck.id
    : selectedTruckId !== 'all'
    ? Number(selectedTruckId)
    : undefined;

  const filtersKey = [effectiveTruckId ?? 'all', statusFilter, severityFilter, appliesToFilter, blockingOnly, page, perPage];

  const { data, isLoading, isFetching, isError, refetch } = useQuery<PaginatorResponse<InspectionDefect>>({
    queryKey: ['inspection-defects', truck?.id ?? 'fleet', ...filtersKey],
    queryFn: () =>
      api.get<PaginatorResponse<InspectionDefect>>('/inspection-defects', {
        truck_id: effectiveTruckId,
        status: statusFilter,
        severity: severityFilter,
        applies_to: appliesToFilter,
        blocking: blockingOnly ? 1 : undefined,
        page,
        per_page: perPage,
      }),
  });

  const { items, meta } = normalizePaginator(data);

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) =>
      api.patch(`/inspection-defects/${id}`, payload),
    onSuccess: async (_res, vars) => {
      toast.success(vars.payload.status ? 'Defect status updated.' : 'Defect details saved.');
      await invalidateInspectionData(queryClient);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to update defect.'));
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (id: number) =>
      api.post(`/inspection-defects/${id}/verify`, { reason: 'Fix verified from truck inspections panel' }),
    onSuccess: async () => {
      toast.success('Defect verified and closed.');
      await invalidateInspectionData(queryClient);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to verify defect.'));
    },
  });

  const handleOpenPhoto = async (resultId: number) => {
    setOpeningPhotoId(resultId);
    try {
      await openProtectedFile(`/inspection-results/${resultId}/photo`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to open photo'));
    } finally {
      setOpeningPhotoId(null);
    }
  };

  const resetPage = () => setPage(1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {!truck && (
          <select
            value={selectedTruckId}
            onChange={(e) => {
              setSelectedTruckId(e.target.value);
              resetPage();
            }}
            className={`${FILTER_SELECT_CLASSES} w-full sm:w-40`}
            aria-label="Filter defects by truck"
          >
            <option value="all">All trucks</option>
            {truckOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.reg_number}
              </option>
            ))}
          </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            resetPage();
          }}
          className={`${FILTER_SELECT_CLASSES} w-full sm:w-40`}
          aria-label="Filter defects by status"
        >
          <option value="all">All statuses</option>
          {(['open', 'in_repair', 'fixed', 'verified'] as InspectionDefectStatus[]).map((s) => (
            <option key={s} value={s}>
              {DEFECT_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value);
            resetPage();
          }}
          className={`${FILTER_SELECT_CLASSES} w-full sm:w-36`}
          aria-label="Filter defects by severity"
        >
          <option value="all">All severities</option>
          <option value="critical">Critical</option>
          <option value="minor">Minor</option>
        </select>
        <select
          value={appliesToFilter}
          onChange={(e) => {
            setAppliesToFilter(e.target.value);
            resetPage();
          }}
          className={`${FILTER_SELECT_CLASSES} w-full sm:w-40`}
          aria-label="Filter defects by unit"
        >
          <option value="all">All units</option>
          <option value="head">Truck Head</option>
          <option value="coupling">Coupling</option>
          <option value="trailer">Trailer</option>
        </select>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none h-9 px-3 rounded-lg border border-border bg-card">
          <input
            type="checkbox"
            checked={blockingOnly}
            onChange={(e) => {
              setBlockingOnly(e.target.checked);
              resetPage();
            }}
            className="h-3.5 w-3.5 accent-primary rounded"
          />
          Blocking only
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="ml-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {isSupervisor && (
        <p className="text-xs text-muted-foreground">
          You can update repair progress and fix notes. Repair costs and defect verification are managed by owner/manager roles.
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
          Failed to load defects.{' '}
          <button type="button" onClick={() => refetch()} className="underline font-semibold ml-1">
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {truck
              ? blockingOnly
                ? 'No dispatch-blocking critical defects for this truck.'
                : 'No inspection defects found for this truck with the selected filters.'
              : blockingOnly
              ? 'No dispatch-blocking critical defects found.'
              : 'No inspection defects match the selected filters.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((defect) => {
            const blocking = isDefectBlocking(defect);
            return (
              <DefectCard
                key={`${defect.id}-${defect.status}-${defect.fix_note ?? ''}-${defect.repair_cost ?? ''}`}
                defect={defect}
                blocking={blocking}
                showTruck={!truck}
                canUpdateDefect={canUpdateDefect}
                canEditCost={canEditCost}
                canVerifyDefect={canVerifyDefect}
                onViewInspection={onViewInspection}
                onOpenPhoto={handleOpenPhoto}
                openingPhotoId={openingPhotoId}
                isUpdating={updateMutation.isPending}
                isVerifying={verifyMutation.isPending}
                onUpdate={(payload) => updateMutation.mutate({ id: defect.id, payload })}
                onVerify={() => verifyMutation.mutate(defect.id)}
              />
            );
          })}
        </div>
      )}

      {meta && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>
              Showing {meta.from ?? 0}–{meta.to ?? 0} of {meta.total} defects
            </span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                resetPage();
              }}
              className="h-8 px-2 rounded-lg border border-input bg-card text-xs"
              aria-label="Defects per page"
            >
              {[10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isFetching}
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              Prev
            </Button>
            <span className="px-1 font-medium text-foreground">
              Page {meta.current_page ?? page} of {Math.max(1, meta.last_page)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= meta.last_page || isFetching}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

interface DefectCardProps {
  defect: InspectionDefect;
  blocking: boolean;
  showTruck: boolean;
  canUpdateDefect: boolean;
  canEditCost: boolean;
  canVerifyDefect: boolean;
  onViewInspection: (id: number) => void;
  onOpenPhoto: (resultId: number) => void;
  openingPhotoId: number | null;
  isUpdating: boolean;
  isVerifying: boolean;
  onUpdate: (payload: Record<string, unknown>) => void;
  onVerify: () => void;
}

function DefectCard({
  defect,
  blocking,
  showTruck,
  canUpdateDefect,
  canEditCost,
  canVerifyDefect,
  onViewInspection,
  onOpenPhoto,
  openingPhotoId,
  isUpdating,
  isVerifying,
  onUpdate,
  onVerify,
}: DefectCardProps) {
  const [fixNote, setFixNote] = useState(defect.fix_note ?? '');
  const [repairCost, setRepairCost] = useState(
    defect.repair_cost !== null && defect.repair_cost !== undefined ? String(defect.repair_cost) : ''
  );
  const [confirmVerify, setConfirmVerify] = useState(false);

  const originalCost =
    defect.repair_cost !== null && defect.repair_cost !== undefined ? String(defect.repair_cost) : '';
  const noteDirty = fixNote !== (defect.fix_note ?? '');
  const costDirty = canEditCost && repairCost !== originalCost;
  const hasDirtyDetails = noteDirty || costDirty;

  const buildDetailsPayload = () => {
    const payload: Record<string, unknown> = {};
    if (noteDirty) payload.fix_note = fixNote.trim() || null;
    if (costDirty) {
      if (repairCost.trim() === '') {
        payload.repair_cost = null;
      } else {
        const parsed = Number(repairCost);
        if (Number.isNaN(parsed) || parsed < 0) {
          return null;
        }
        payload.repair_cost = parsed;
      }
    }
    return payload;
  };

  const handleTransition = (target: InspectionDefectStatus) => {
    if (target === 'fixed' && !fixNote.trim()) {
      toast.error('A fix note is required when marking a defect as fixed.');
      return;
    }
    const details = buildDetailsPayload();
    if (details === null) {
      toast.error('Repair cost must be a non-negative number.');
      return;
    }
    const payload: Record<string, unknown> = { status: target };
    if (fixNote.trim()) payload.fix_note = fixNote.trim();
    if (details.repair_cost !== undefined) payload.repair_cost = details.repair_cost;
    onUpdate(payload);
  };

  const handleSaveDetails = () => {
    const payload = buildDetailsPayload();
    if (payload === null) {
      toast.error('Repair cost must be a non-negative number.');
      return;
    }
    if (defect.status === 'fixed' && noteDirty && !fixNote.trim()) {
      toast.error('Fix note cannot be cleared while a defect is marked fixed.');
      return;
    }
    onUpdate(payload);
  };

  const transitions = TRANSITIONS[defect.status] ?? [];
  const hasPhotos = Boolean(defect.result?.id && defect.result?.photo_cloudinary_public_id);
  const resultPhotoId = defect.result?.id;
  const unitLabel =
    defect.applies_to === 'trailer'
      ? `Trailer ${defect.trailer?.reg_number ?? ''}`.trim()
      : defect.applies_to === 'coupling'
      ? 'Coupling (Head + Trailer)'
      : 'Truck Head';

  return (
    <Card className={blocking ? 'border-destructive/40' : 'border-border'}>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <DefectStatusBadge status={defect.status} />
          <SeverityBadge severity={defect.severity} />
          {showTruck && defect.truck?.reg_number && (
            <Badge variant="secondary" className="font-mono">
              Truck {defect.truck.reg_number}
            </Badge>
          )}
          <Badge variant="outline">{unitLabel}</Badge>
          {blocking && (
            <Badge variant="destructive">
              <ShieldAlert className="h-3 w-3" />
              <span>Blocks dispatch</span>
            </Badge>
          )}
          {defect.repair_cost !== undefined && defect.repair_cost !== null && (
            <span className="ml-auto text-sm font-semibold text-foreground">
              Cost: {formatKES(defect.repair_cost)}
            </span>
          )}
        </div>

        <div className="space-y-1">
          {defect.result?.label_snapshot && defect.result.label_snapshot !== defect.description && (
            <p className="text-sm font-semibold text-foreground">{defect.result.label_snapshot}</p>
          )}
          <p className="text-sm text-foreground">{defect.description}</p>
          <p className="text-xs text-muted-foreground">
            Reported {formatDateTime(defect.reported_at)}
            {defect.reportedBy?.name ? ` by ${defect.reportedBy.name}` : ''}
            {' · '}
            <button
              type="button"
              onClick={() => onViewInspection(defect.inspection_id)}
              className="text-primary hover:underline font-medium"
            >
              View inspection #{defect.inspection_id}
            </button>
          </p>
          {hasPhotos && resultPhotoId && (
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenPhoto(resultPhotoId)}
                disabled={openingPhotoId === resultPhotoId}
              >
                {openingPhotoId === resultPhotoId ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5 mr-1.5" />
                )}
                View Defect Photo
              </Button>
            </div>
          )}
        </div>

        {defect.fix_note && (
          <div className="rounded-lg bg-muted/60 p-3 text-xs space-y-1">
            <p className="font-semibold text-foreground">Fix note</p>
            <p className="text-foreground whitespace-pre-wrap">{defect.fix_note}</p>
            {(defect.fixedBy?.name || defect.fixed_at) && (
              <p className="text-muted-foreground">
                {defect.fixedBy?.name ? `By ${defect.fixedBy.name}` : ''}
                {defect.fixed_at ? ` on ${formatDateTime(defect.fixed_at)}` : ''}
              </p>
            )}
          </div>
        )}

        {defect.status === 'fixed' && (
          <div className="rounded-lg border border-info/30 bg-info-bg/30 p-2.5 text-xs text-foreground">
            {defect.severity === 'critical'
              ? 'Critical defects still block dispatch and post-trip maintenance hold release until an owner/manager verifies the fix.'
              : 'Fix recorded. An owner/manager can verify to close this defect.'}
          </div>
        )}

        {defect.status === 'verified' && (
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-success" />
            <span>
              Verified {defect.verifiedBy?.name ? `by ${defect.verifiedBy.name}` : ''}
              {defect.verified_at ? ` on ${formatDateTime(defect.verified_at)}` : ''}. Closed.
            </span>
          </div>
        )}

        {canUpdateDefect && defect.status !== 'verified' && (
          <div className="border-t border-border pt-3 space-y-3">
            <div className={`grid grid-cols-1 ${canEditCost ? 'sm:grid-cols-3' : ''} gap-3`}>
              <div className={`space-y-1.5 ${canEditCost ? 'sm:col-span-2' : ''}`}>
                <label className="text-xs font-semibold text-foreground">
                  Fix Note <span className="text-destructive">*</span>{' '}
                  <span className="font-normal text-muted-foreground">(required for Mark Fixed)</span>
                </label>
                <textarea
                  rows={2}
                  value={fixNote}
                  onChange={(e) => setFixNote(e.target.value)}
                  className={TEXTAREA_CLASSES}
                  placeholder="Describe parts replaced, repair performed, workshop invoice ref..."
                  maxLength={2000}
                />
              </div>
              {canEditCost && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Repair Cost (KES)</label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={repairCost}
                    onChange={(e) => setRepairCost(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {transitions.map((t) => (
                <Button
                  key={t.status}
                  type="button"
                  size="sm"
                  variant={t.variant}
                  disabled={isUpdating}
                  onClick={() => handleTransition(t.status)}
                >
                  {t.status === 'in_repair' && <Wrench className="h-3.5 w-3.5 mr-1.5" />}
                  {t.label}
                </Button>
              ))}
              {hasDirtyDetails && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isUpdating}
                  onClick={handleSaveDetails}
                >
                  Save Details
                </Button>
              )}
            </div>
          </div>
        )}

        {canVerifyDefect && defect.status === 'fixed' && (
          <div className="border-t border-border pt-3">
            {!confirmVerify ? (
              <Button
                type="button"
                size="sm"
                variant="success"
                onClick={() => setConfirmVerify(true)}
                disabled={isVerifying}
              >
                <ShieldCheck className="h-4 w-4 mr-1.5" />
                Verify Fix
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-foreground">Confirm repair is complete? This closes the defect permanently.</span>
                <Button
                  type="button"
                  size="sm"
                  variant="success"
                  disabled={isVerifying}
                  onClick={() => {
                    setConfirmVerify(false);
                    onVerify();
                  }}
                >
                  {isVerifying && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
                  Confirm Verify
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmVerify(false)}
                  disabled={isVerifying}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
