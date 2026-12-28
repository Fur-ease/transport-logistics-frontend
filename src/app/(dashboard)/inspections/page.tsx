'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Loader2, Plus, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatCard } from '@/components/shared/StatCard';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { api } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { Inspection, PaginatorResponse, Truck } from '@/types';
import { InspectionDetailDialog } from '@/components/inspections/InspectionDetailDialog';
import { InspectionHistorySection } from '@/components/inspections/InspectionHistorySection';
import { InspectionDefectsSection } from '@/components/inspections/InspectionDefectsSection';
import { InspectionAlertsSection } from '@/components/inspections/InspectionAlertsSection';
import { NewInspectionDialog } from '@/components/inspections/NewInspectionDialog';
import {
  INSPECTION_VIEWER_ROLES,
  SELECT_CLASSES,
  getApiErrorMessage,
  invalidateInspectionData,
  normalizePaginator,
} from '@/components/inspections/inspection-utils';

export default function InspectionsPage() {
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const role = user?.role ?? '';

  const canView = (INSPECTION_VIEWER_ROLES as string[]).includes(role);
  const isOwnerRole = role === 'owner';
  const canVerifyInspections = role === 'owner' || role === 'manager';
  const isSupervisor = role === 'supervisor';

  const [detailInspectionId, setDetailInspectionId] = useState<number | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const [truckPickerOpen, setTruckPickerOpen] = useState(false);
  const [pickerTruckId, setPickerTruckId] = useState('');
  const [inspectionTruck, setInspectionTruck] = useState<Truck | null>(null);
  const [newInspectionOpen, setNewInspectionOpen] = useState(false);

  const trucksQuery = useQuery<PaginatorResponse<Truck>>({
    queryKey: ['trucks', 'inspection-filter'],
    queryFn: () => api.get<PaginatorResponse<Truck>>('/trucks', { per_page: 100, sort: 'reg_number' }),
    enabled: canView,
    staleTime: 60_000,
  });
  const trucks = normalizePaginator(trucksQuery.data).items;
  const heldTrucks = trucks.filter((t) => t.inspection_hold_at && t.status === 'maintenance');

  const useDefectCountQuery = (key: string, params: Record<string, string | number>) =>
    useQuery<PaginatorResponse<unknown>>({
      queryKey: ['inspection-defects', 'fleet', 'summary', key],
      queryFn: () => api.get<PaginatorResponse<unknown>>('/inspection-defects', { ...params, per_page: 1 }),
      enabled: canView,
      staleTime: 15_000,
    });

  const blockingSummary = useDefectCountQuery('blocking', { blocking: 1 });
  const openSummary = useDefectCountQuery('open', { status: 'open' });
  const inRepairSummary = useDefectCountQuery('in_repair', { status: 'in_repair' });
  const fixedSummary = useDefectCountQuery('fixed', { status: 'fixed' });
  const countFrom = (res?: PaginatorResponse<unknown>) => normalizePaginator(res).meta?.total ?? 0;

  const verifyInspectionMutation = useMutation({
    mutationFn: (inspectionId: number) => api.post(`/inspections/${inspectionId}/verify`, {}),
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

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Inspections"
          breadcrumbs={[{ label: 'Fleet' }, { label: 'Inspections' }]}
        />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Your account does not have access to truck inspections.
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedPickerTruck = trucks.find((t) => String(t.id) === pickerTruckId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Truck Inspections"
        description="Fleet-wide inspection history, defect repair tracking, verification, and due alerts."
        breadcrumbs={[{ label: 'Fleet' }, { label: 'Inspections' }]}
        actions={
          <>
            {isOwnerRole && (
              <Button variant="outline" asChild>
                <Link href="/inspections/checklist">
                  <ClipboardList className="h-4 w-4 mr-2" />
                  Checklist Template
                </Link>
              </Button>
            )}
            {isSupervisor && (
              <Button
                type="button"
                onClick={() => {
                  setPickerTruckId('');
                  setTruckPickerOpen(true);
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                New Inspection
              </Button>
            )}
          </>
        }
      />

      {heldTrucks.length > 0 && (
        <div className="rounded-xl border border-warning/40 bg-warning-bg/40 px-4 py-3 flex items-start gap-3">
          <Wrench className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm space-y-1.5">
            <p className="font-semibold text-foreground">
              {heldTrucks.length} truck(s) on post-trip maintenance hold
            </p>
            <p className="text-muted-foreground">
              Dispatch is blocked until the post-trip inspection is verified, all critical defects are verified, and no
              trips are active.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {heldTrucks.map((t) => (
                <Link
                  key={t.id}
                  href={`/trucks/${t.id}`}
                  className="inline-flex items-center rounded-md border border-warning/40 bg-card px-2 py-0.5 text-xs font-mono font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  {t.reg_number}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Dispatch-Blocking Defects"
          value={countFrom(blockingSummary.data)}
          subtitle="Critical and not yet verified"
          icon={<ShieldAlert className="h-5 w-5" />}
          valueClassName={countFrom(blockingSummary.data) > 0 ? 'text-destructive font-semibold' : undefined}
        />
        <StatCard
          title="Open Defects"
          value={countFrom(openSummary.data)}
          subtitle="Reported, awaiting repair"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <StatCard
          title="In Repair"
          value={countFrom(inRepairSummary.data)}
          subtitle="Currently being worked on"
          icon={<Wrench className="h-5 w-5" />}
        />
        <StatCard
          title="Fixed · To Verify"
          value={countFrom(fixedSummary.data)}
          subtitle="Fixed, awaiting verification"
          icon={<ShieldCheck className="h-5 w-5" />}
        />
      </div>

      <Tabs defaultValue="history">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="history" className="flex-1 sm:flex-none">
            Inspection History
          </TabsTrigger>
          <TabsTrigger value="defects" className="flex-1 sm:flex-none">
            Defects Board
          </TabsTrigger>
          <TabsTrigger value="alerts" className="flex-1 sm:flex-none">
            Due &amp; Alerts
          </TabsTrigger>
        </TabsList>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Inspection History</CardTitle>
              <CardDescription>
                {isSupervisor
                  ? 'Immutable inspection submissions. Only supervisors can record new inspections; owners and managers verify them.'
                  : 'Inspection records across your fleet. Owners and managers can verify submitted inspections.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InspectionHistorySection
                canVerify={canVerifyInspections}
                onViewInspection={handleViewInspection}
                onVerifyInspection={handleVerifyInspection}
                verifyingId={verifyingId}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="defects">
          <Card>
            <CardHeader>
              <CardTitle>Defects Board</CardTitle>
              <CardDescription>
                Track repair progress, notes, repair costs, and fix verification across all trucks and trailers.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InspectionDefectsSection onViewInspection={handleViewInspection} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts">
          <InspectionAlertsSection />
        </TabsContent>
      </Tabs>

      <InspectionDetailDialog
        inspectionId={detailInspectionId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        canVerify={canVerifyInspections}
        onVerify={handleVerifyInspection}
        isVerifying={verifyingId !== null}
      />

      {isSupervisor && inspectionTruck && (
        <NewInspectionDialog
          truck={inspectionTruck}
          open={newInspectionOpen}
          onOpenChange={setNewInspectionOpen}
          onSubmitted={() => {
            setNewInspectionOpen(false);
          }}
        />
      )}

      <Dialog open={truckPickerOpen} onOpenChange={setTruckPickerOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Select Truck for Inspection</DialogTitle>
            <DialogDescription>
              Choose the truck head to inspect. You can select a coupled trailer inside the inspection form.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {trucks.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                {trucksQuery.isLoading ? 'Loading trucks...' : 'No trucks found in your fleet.'}
              </p>
            ) : (
              <select
                value={pickerTruckId}
                onChange={(e) => setPickerTruckId(e.target.value)}
                className={SELECT_CLASSES}
                aria-label="Select truck for inspection"
              >
                <option value="">Select a truck...</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.reg_number} ({t.status})
                  </option>
                ))}
              </select>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setTruckPickerOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!selectedPickerTruck}
              onClick={() => {
                if (!selectedPickerTruck) return;
                setInspectionTruck(selectedPickerTruck);
                setTruckPickerOpen(false);
                setNewInspectionOpen(true);
              }}
            >
              {newInspectionOpen && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
