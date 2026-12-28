'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatCard } from '@/components/shared/StatCard';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/providers/AuthProvider';
import { Inspection, PaginatorResponse, Truck } from '@/types';
import { InspectionDetailDialog } from './InspectionDetailDialog';
import { InspectionHistorySection } from './InspectionHistorySection';
import { InspectionDefectsSection } from './InspectionDefectsSection';
import { NewInspectionDialog } from './NewInspectionDialog';
import {
  getApiErrorMessage,
  invalidateInspectionData,
  normalizePaginator,
} from './inspection-utils';

export function TruckInspectionsPanel({ truck }: { truck: Truck }) {
  const queryClient = useQueryClient();
  const { user, isSupervisor } = useAuth();
  const canVerifyInspections = user?.role === 'owner' || user?.role === 'manager';

  const [section, setSection] = useState<'history' | 'defects'>('history');
  const [newInspectionOpen, setNewInspectionOpen] = useState(false);
  const [detailInspectionId, setDetailInspectionId] = useState<number | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const blockingSummary = useQuery<PaginatorResponse<unknown>>({
    queryKey: ['inspection-defects', truck.id, 'summary', 'blocking'],
    queryFn: () => api.get<PaginatorResponse<unknown>>('/inspection-defects', { truck_id: truck.id, blocking: 1, per_page: 1 }),
    staleTime: 15_000,
  });
  const openSummary = useQuery<PaginatorResponse<unknown>>({
    queryKey: ['inspection-defects', truck.id, 'summary', 'open'],
    queryFn: () => api.get<PaginatorResponse<unknown>>('/inspection-defects', { truck_id: truck.id, status: 'open', per_page: 1 }),
    staleTime: 15_000,
  });
  const inRepairSummary = useQuery<PaginatorResponse<unknown>>({
    queryKey: ['inspection-defects', truck.id, 'summary', 'in_repair'],
    queryFn: () => api.get<PaginatorResponse<unknown>>('/inspection-defects', { truck_id: truck.id, status: 'in_repair', per_page: 1 }),
    staleTime: 15_000,
  });
  const fixedSummary = useQuery<PaginatorResponse<unknown>>({
    queryKey: ['inspection-defects', truck.id, 'summary', 'fixed'],
    queryFn: () => api.get<PaginatorResponse<unknown>>('/inspection-defects', { truck_id: truck.id, status: 'fixed', per_page: 1 }),
    staleTime: 15_000,
  });

  const countFrom = (res?: PaginatorResponse<unknown>) => normalizePaginator(res).meta?.total ?? 0;

  const verifyInspectionMutation = useMutation({
    mutationFn: (inspectionId: number) =>
      api.post(`/inspections/${inspectionId}/verify`, {}),
    onSuccess: async () => {
      toast.success('Inspection verified.');
      await invalidateInspectionData(queryClient);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to verify inspection.'));
    },
    onSettled: () => {
      setVerifyingId(null);
    },
  });

  const handleVerifyInspection = (inspectionId: number) => {
    setVerifyingId(inspectionId);
    verifyInspectionMutation.mutate(inspectionId);
  };

  const handleViewInspection = (inspectionId: number) => {
    setDetailInspectionId(inspectionId);
    setDetailOpen(true);
  };

  const blockingCount = countFrom(blockingSummary.data);
  const openCount = countFrom(openSummary.data);
  const inRepairCount = countFrom(inRepairSummary.data);
  const fixedCount = countFrom(fixedSummary.data);

  return (
    <div className="space-y-6">
      {truck.inspection_hold_at && truck.status === 'maintenance' && (
        <div className="rounded-xl border border-warning/40 bg-warning-bg/40 px-4 py-3 flex items-start gap-3">
          <Wrench className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm space-y-1">
            <p className="font-semibold text-foreground">
              Post-trip inspection maintenance hold active (since {formatDateTime(truck.inspection_hold_at)})
            </p>
            <p className="text-muted-foreground">
              {truck.reg_number} cannot be dispatched while on this hold. An owner/manager must verify the post-trip
              inspection, all critical defects must be marked verified (not just fixed), and the truck must have no
              planned or in-transit trips before it returns to Available.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Dispatch-Blocking Defects"
          value={blockingCount}
          subtitle="Critical and not yet verified"
          icon={<ShieldAlert className="h-5 w-5" />}
          valueClassName={blockingCount > 0 ? 'text-destructive font-semibold' : undefined}
        />
        <StatCard
          title="Open Defects"
          value={openCount}
          subtitle="Reported, awaiting repair"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <StatCard
          title="In Repair"
          value={inRepairCount}
          subtitle="Currently being worked on"
          icon={<Wrench className="h-5 w-5" />}
        />
        <StatCard
          title="Fixed · To Verify"
          value={fixedCount}
          subtitle="Fixed, awaiting verification"
          icon={<ShieldCheck className="h-5 w-5" />}
        />
      </div>

      <Card>
        <CardHeader className="gap-4 lg:flex-row lg:items-center lg:justify-between lg:space-y-0">
          <div>
            <CardTitle>Inspections &amp; Defects</CardTitle>
            <CardDescription>
              Immutable inspection records and repair workflows for {truck.reg_number}
              {isSupervisor ? ' · Only supervisors can submit inspections.' : '.'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg bg-secondary p-1 border border-border">
              <button
                type="button"
                onClick={() => setSection('history')}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-all',
                  section === 'history'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Inspection History
              </button>
              <button
                type="button"
                onClick={() => setSection('defects')}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-all',
                  section === 'defects'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Defects ({blockingCount > 0 ? `${blockingCount} blocking` : `${openCount + inRepairCount} active`})
              </button>
            </div>
            {isSupervisor && (
              <Button type="button" size="sm" onClick={() => setNewInspectionOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" />
                New Inspection
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {section === 'history' ? (
            <InspectionHistorySection
              truck={truck}
              canVerify={canVerifyInspections}
              onViewInspection={handleViewInspection}
              onVerifyInspection={handleVerifyInspection}
              verifyingId={verifyingId}
            />
          ) : (
            <InspectionDefectsSection
              truck={truck}
              onViewInspection={handleViewInspection}
            />
          )}
        </CardContent>
      </Card>

      <InspectionDetailDialog
        inspectionId={detailInspectionId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        canVerify={canVerifyInspections}
        onVerify={handleVerifyInspection}
        isVerifying={verifyInspectionMutation.isPending}
      />

      {isSupervisor && (
        <NewInspectionDialog
          truck={truck}
          open={newInspectionOpen}
          onOpenChange={setNewInspectionOpen}
          onSubmitted={(inspection: Inspection, message: string) => {
            if (inspection.type === 'post_trip') {
              toast.success(
                inspection.truck?.status === 'maintenance'
                  ? `${message} Truck placed on maintenance hold.`
                  : message
              );
            } else {
              toast.success(message || 'Inspection submitted successfully.');
            }
            invalidateInspectionData(queryClient);
          }}
        />
      )}
    </div>
  );
}
