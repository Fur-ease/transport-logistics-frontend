'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, FileWarning, RefreshCw, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatCard } from '@/components/shared/StatCard';

interface DueUnitItem {
  unit_type: string;
  unit_id: number;
  reg_number?: string | null;
  maintenance_record_id?: number;
  status: string;
  next_inspection_due_date?: string | null;
  next_inspection_due_km?: number | null;
  next_due_date?: string | null;
  next_due_km?: number | null;
  odometer_km?: number | null;
}

interface ExpectedBackItem {
  trip_id: number;
  reference?: string | null;
  truck_id: number;
  truck_reg_number?: string | null;
  trailer_id?: number | null;
  trailer_reg_number?: string | null;
  end_date: string;
  status: string;
}

interface ComplianceExpiryItem {
  document_id: number;
  type: string;
  unit_type: string;
  unit_id: number;
  reg_number?: string | null;
  expiry_date: string;
  status: string;
}

export interface InspectionAlertsSummary {
  counts: {
    inspection_due: number;
    inspection_overdue: number;
    service_due: number;
    service_overdue: number;
    expected_back: number;
    expected_back_overdue: number;
    compliance_expiry: number;
    compliance_expired: number;
  };
  inspection_due: DueUnitItem[];
  service_due: DueUnitItem[];
  expected_back: ExpectedBackItem[];
  compliance_expiry: ComplianceExpiryItem[];
}

function AlertStatusBadge({ status }: { status: string }) {
  if (status === 'overdue' || status === 'expired') {
    return <Badge variant="destructive">{status === 'expired' ? 'Expired' : 'Overdue'}</Badge>;
  }
  return (
    <Badge variant="warning">{status === 'expiring_soon' ? 'Expiring soon' : 'Due soon'}</Badge>
  );
}

export function InspectionAlertsSection() {
  const { data, isLoading, isFetching, isError, refetch } = useQuery<{ data: InspectionAlertsSummary }>({
    queryKey: ['inspection-alerts', 'summary'],
    queryFn: () => api.get<{ data: InspectionAlertsSummary }>('/inspections/alerts'),
    staleTime: 30_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data?.data) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
        Failed to load inspection alerts.{' '}
        <button type="button" onClick={() => refetch()} className="underline font-semibold ml-1">
          Retry
        </button>
      </div>
    );
  }

  const summary = data.data;
  const { counts } = summary;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Units due within 30 days or 1,000 km, trips expected back, and NTSA inspection / insurance expiry.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Alerts
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Inspections Due"
          value={counts.inspection_due}
          subtitle={`${counts.inspection_overdue} overdue`}
          icon={<CalendarClock className="h-5 w-5" />}
          valueClassName={counts.inspection_overdue > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          title="Service Due"
          value={counts.service_due}
          subtitle={`${counts.service_overdue} overdue`}
          icon={<Wrench className="h-5 w-5" />}
          valueClassName={counts.service_overdue > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          title="Expected Back"
          value={counts.expected_back}
          subtitle={`${counts.expected_back_overdue} overdue return`}
          icon={<AlertTriangle className="h-5 w-5" />}
          valueClassName={counts.expected_back_overdue > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          title="Compliance Expiry"
          value={counts.compliance_expiry}
          subtitle={`${counts.compliance_expired} expired`}
          icon={<FileWarning className="h-5 w-5" />}
          valueClassName={counts.compliance_expired > 0 ? 'text-destructive' : undefined}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Inspections Due</CardTitle>
            <CardDescription>Head and trailer periodic inspections approaching or past due</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.inspection_due.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No inspections due soon.</p>
            ) : (
              <ul className="divide-y divide-border max-h-72 overflow-y-auto">
                {summary.inspection_due.map((item) => (
                  <li key={`${item.unit_type}-${item.unit_id}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-foreground">
                        {item.unit_type === 'trailer' ? 'Trailer' : 'Head'}{' '}
                        <span className="font-mono">{item.reg_number}</span>
                      </p>
                      <p className="text-muted-foreground">
                        {item.next_inspection_due_date ? `Due ${item.next_inspection_due_date}` : ''}
                        {item.next_inspection_due_km ? ` · ${Number(item.next_inspection_due_km).toLocaleString()} km` : ''}
                      </p>
                    </div>
                    <AlertStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Service Due</CardTitle>
            <CardDescription>Latest scheduled maintenance service thresholds</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.service_due.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No service intervals due soon.</p>
            ) : (
              <ul className="divide-y divide-border max-h-72 overflow-y-auto">
                {summary.service_due.map((item) => (
                  <li key={item.maintenance_record_id ?? `service-${item.unit_id}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-foreground font-mono">{item.reg_number ?? `Truck #${item.unit_id}`}</p>
                      <p className="text-muted-foreground">
                        {item.next_due_date ? `Due ${item.next_due_date}` : ''}
                        {item.next_due_km ? ` · ${Number(item.next_due_km).toLocaleString()} km` : ''}
                      </p>
                    </div>
                    <AlertStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Trips Expected Back</CardTitle>
            <CardDescription>In-transit trips with end date today, overdue, or due tomorrow</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.expected_back.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No trips due back imminently.</p>
            ) : (
              <ul className="divide-y divide-border max-h-72 overflow-y-auto">
                {summary.expected_back.map((item) => (
                  <li key={item.trip_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-foreground">
                        {item.truck_reg_number ?? `Truck #${item.truck_id}`}
                        {item.trailer_reg_number ? ` + ${item.trailer_reg_number}` : ''}
                      </p>
                      <p className="text-muted-foreground">
                        {item.reference ? `${item.reference} · ` : ''}ETA {item.end_date}
                      </p>
                    </div>
                    <AlertStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Insurance &amp; NTSA Expiry</CardTitle>
            <CardDescription>Insurance and NTSA inspection documents expiring within 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.compliance_expiry.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No documents expiring soon.</p>
            ) : (
              <ul className="divide-y divide-border max-h-72 overflow-y-auto">
                {summary.compliance_expiry.map((item) => (
                  <li key={item.document_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-foreground font-mono">{item.reg_number ?? `#${item.unit_id}`}</p>
                      <p className="text-muted-foreground">
                        {item.type === 'ntsa_inspection' ? 'NTSA Inspection' : 'Insurance'} · Expires {item.expiry_date}
                      </p>
                    </div>
                    <AlertStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
