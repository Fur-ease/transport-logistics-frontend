'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import {
  FileCheck,
  AlertTriangle,
  Pencil,
  Trash2,
  FileSpreadsheet,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { MoneyText } from '@/components/shared/MoneyText';
import { HistoryTimeline } from '@/components/shared/HistoryTimeline';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/Sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { api, downloadProtectedApiFile } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { syncFinancialState } from '@/lib/liveSync';
import { formatDate, formatKm } from '@/lib/formatters';
import { Driver } from '@/types';

const driverSchema = z.object({
  name: z.string().min(3, 'Driver full name is required'),
  phone: z.string().min(10, 'Valid phone number required'),
  id_number: z.string().trim().max(50).optional().or(z.literal('')),
  licence_no: z.string().min(5, 'Valid driver licence number required'),
  licence_expiry: z.string().min(1, 'Licence expiry date required'),
  port_pass_no: z.string().trim().max(100).optional().or(z.literal('')),
  port_pass_expiry: z.string().optional().or(z.literal('')),
  status: z.enum(['active', 'on_trip', 'on_leave', 'inactive']),
});
type DriverFormData = z.infer<typeof driverSchema>;

export default function DriverDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isOwner, isManager } = useAuth();
  const canManage = isOwner || isManager;
  const driverId = params.id as string;
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState('all');
  const [exportYear, setExportYear] = useState('all');
  const [isExporting, setIsExporting] = useState(false);

  // Trips tab filters & pagination
  const [tripSearch, setTripSearch] = useState('');
  const [tripStatusFilter, setTripStatusFilter] = useState('all');
  const [tripMonthFilter, setTripMonthFilter] = useState('all');
  const [tripYearFilter, setTripYearFilter] = useState('all');
  const [tripPage, setTripPage] = useState(1);
  const [tripPerPage, setTripPerPage] = useState(10);

  // Advances tab filters & pagination
  const [advSearch, setAdvSearch] = useState('');
  const [advStatusFilter, setAdvStatusFilter] = useState('all');
  const [advPage, setAdvPage] = useState(1);
  const [advPerPage, setAdvPerPage] = useState(10);

  const { data, isLoading } = useQuery<{ data: Driver }>({
    queryKey: ['driver', driverId],
    queryFn: () => api.get<{ data: Driver }>(`/drivers/${driverId}`),
  });

  const driver = data?.data;
  const editForm = useForm<DriverFormData>({ resolver: zodResolver(driverSchema) });

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    (driver?.trips ?? []).forEach((trip) => {
      if (!trip.start_date) return;
      const y = new Date(trip.start_date).getFullYear();
      if (!Number.isNaN(y)) years.add(y);
    });
    const current = new Date().getFullYear();
    years.add(current);
    return Array.from(years).sort((a, b) => b - a);
  }, [driver?.trips]);

  const monthOptions = [
    { value: '1', label: 'January' },
    { value: '2', label: 'February' },
    { value: '3', label: 'March' },
    { value: '4', label: 'April' },
    { value: '5', label: 'May' },
    { value: '6', label: 'June' },
    { value: '7', label: 'July' },
    { value: '8', label: 'August' },
    { value: '9', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' },
  ];

  const getTripMileage = (trip: NonNullable<Driver['trips']>[number]) =>
    trip.total_distance_km ??
    (trip.end_odometer != null && trip.start_odometer != null && trip.end_odometer >= trip.start_odometer
      ? trip.end_odometer - trip.start_odometer
      : 0);

  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase();
    return (driver?.trips ?? []).filter((trip) => {
      if (tripStatusFilter !== 'all' && trip.status !== tripStatusFilter) return false;
      if (tripMonthFilter !== 'all' || tripYearFilter !== 'all') {
        if (!trip.start_date) return false;
        const d = new Date(trip.start_date);
        if (tripMonthFilter !== 'all' && d.getMonth() + 1 !== Number(tripMonthFilter)) return false;
        if (tripYearFilter !== 'all' && d.getFullYear() !== Number(tripYearFilter)) return false;
      }
      if (q) {
        const hay = [
          trip.reference,
          trip.origin,
          trip.destination,
          trip.truck?.reg_number,
          trip.customer?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [driver?.trips, tripSearch, tripStatusFilter, tripMonthFilter, tripYearFilter]);

  const tripLastPage = Math.max(1, Math.ceil(filteredTrips.length / tripPerPage));
  const safeTripPage = Math.min(tripPage, tripLastPage);
  const pagedTrips = useMemo(
    () => filteredTrips.slice((safeTripPage - 1) * tripPerPage, safeTripPage * tripPerPage),
    [filteredTrips, safeTripPage, tripPerPage]
  );
  const tripFrom = filteredTrips.length ? (safeTripPage - 1) * tripPerPage + 1 : 0;
  const tripTo = filteredTrips.length ? Math.min(safeTripPage * tripPerPage, filteredTrips.length) : 0;
  const filteredTripsMileage = useMemo(
    () => filteredTrips.reduce((sum, t) => sum + getTripMileage(t), 0),
    [filteredTrips]
  );
  const filteredTripsRevenue = useMemo(
    () => filteredTrips.reduce((sum, t) => sum + Number(t.agreed_rate ?? 0), 0),
    [filteredTrips]
  );
  const hasTripFilters = Boolean(tripSearch) || tripStatusFilter !== 'all' || tripMonthFilter !== 'all' || tripYearFilter !== 'all';

  const filteredAdvances = useMemo(() => {
    const q = advSearch.trim().toLowerCase();
    return (driver?.advances ?? []).filter((adv) => {
      if (advStatusFilter !== 'all' && adv.status !== advStatusFilter) return false;
      if (q) {
        const hay = `${adv.trip_reference ?? ''} ${adv.status ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [driver?.advances, advSearch, advStatusFilter]);

  const advLastPage = Math.max(1, Math.ceil(filteredAdvances.length / advPerPage));
  const safeAdvPage = Math.min(advPage, advLastPage);
  const pagedAdvances = useMemo(
    () => filteredAdvances.slice((safeAdvPage - 1) * advPerPage, safeAdvPage * advPerPage),
    [filteredAdvances, safeAdvPage, advPerPage]
  );
  const advFrom = filteredAdvances.length ? (safeAdvPage - 1) * advPerPage + 1 : 0;
  const advTo = filteredAdvances.length ? Math.min(safeAdvPage * advPerPage, filteredAdvances.length) : 0;
  const advTotals = useMemo(
    () =>
      filteredAdvances.reduce(
        (acc, a) => ({
          given: acc.given + Number(a.amount_given ?? 0),
          accepted: acc.accepted + Number(a.expenses_accepted ?? 0),
          returned: acc.returned + Number(a.amount_returned ?? 0),
          balance: acc.balance + Number(a.balance_remaining ?? 0),
        }),
        { given: 0, accepted: 0, returned: 0, balance: 0 }
      ),
    [filteredAdvances]
  );
  const hasAdvFilters = Boolean(advSearch) || advStatusFilter !== 'all';

  const buildPageNumbers = (current: number, total: number) => {
    const pages: (number | '...')[] = [];
    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);
      if (current > 3) pages.push('...');
      for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
      if (current < total - 2) pages.push('...');
      pages.push(total);
    }
    return pages;
  };

  const updateMutation = useMutation({
    mutationFn: (payload: DriverFormData) => api.put(`/drivers/${driverId}`, { ...payload, version: driver?.version }),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Driver updated');
      setEditOpen(false);
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to update driver'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.delete<{ message?: string }>(`/drivers/${driverId}`),
    onSuccess: async (res) => {
      await syncFinancialState(queryClient);
      toast.success(res?.message || 'Driver removed');
      setDeleteOpen(false);
      router.push('/drivers');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to remove driver'),
  });

  const openEdit = () => {
    if (!driver) return;
    editForm.reset({
      name: driver.name || '',
      phone: driver.phone || '',
      id_number: driver.id_number || '',
      licence_no: driver.licence_no || '',
      licence_expiry: driver.licence_expiry ? String(driver.licence_expiry).slice(0, 10) : '',
      port_pass_no: driver.port_pass_no || '',
      port_pass_expiry: driver.port_pass_expiry ? String(driver.port_pass_expiry).slice(0, 10) : '',
      status: driver.status as DriverFormData['status'],
    });
    setEditOpen(true);
  };

  const handleExportExcel = async () => {
    if (!driver) return;
    try {
      setIsExporting(true);
      const params: Record<string, string | number> = {};
      if (exportMonth !== 'all') params.month = exportMonth;
      if (exportYear !== 'all') params.year = exportYear;
      const period = `${exportYear !== 'all' ? exportYear : 'all'}-${exportMonth !== 'all' ? String(exportMonth).padStart(2, '0') : 'all'}`;
      const safeName = (driver.name || 'driver').replace(/[^A-Za-z0-9_-]+/g, '_');
      await downloadProtectedApiFile(
        `/drivers/${driver.id}/export`,
        `${safeName}_trips_${period}.xlsx`,
        params
      );
      toast.success('Driver trips exported to Excel');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed to export driver trips');
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading || !driver) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const licenceDays = Math.ceil((new Date(driver.licence_expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const licenceExpired = licenceDays <= 0;
  const licenceExpiringSoon = licenceDays > 0 && licenceDays <= 30;
  const portPassDays = driver.port_pass_expiry
    ? Math.ceil((new Date(driver.port_pass_expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;
  const portPassExpired = portPassDays !== null && portPassDays <= 0;
  const portPassExpiringSoon = portPassDays !== null && portPassDays > 0 && portPassDays <= 30;

  return (
    <div className="space-y-6">
      <PageHeader
        title={driver.name}
        description={`Licence: ${driver.licence_no} • Phone: ${driver.phone}`}
        backHref="/drivers"
        backLabel="Back to drivers"
        breadcrumbs={[
          { label: 'Drivers Roster', href: '/drivers' },
          { label: driver.name },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={driver.status} />
            {canManage && <Button size="sm" variant="outline" onClick={openEdit}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>}
            {isOwner && <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 className="mr-1.5 h-3.5 w-3.5" />Delete</Button>}
          </div>
        }
      />

      {/* Export */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">Export Driver Trips (Excel)</p>
            <p className="text-xs text-muted-foreground">Includes driver ID/name and mileage totals. Filter by month/year.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
            <div className="min-w-[140px]">
              <label className="text-xs font-medium text-muted-foreground block mb-1">Month</label>
              <select
                value={exportMonth}
                onChange={(e) => setExportMonth(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-input bg-card text-sm"
              >
                <option value="all">All months</option>
                {monthOptions.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div className="min-w-[120px]">
              <label className="text-xs font-medium text-muted-foreground block mb-1">Year</label>
              <select
                value={exportYear}
                onChange={(e) => setExportYear(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-input bg-card text-sm"
              >
                <option value="all">All years</option>
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>
            </div>
            <Button
              onClick={handleExportExcel}
              disabled={isExporting}
              className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white border-0"
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              {isExporting ? 'Exporting...' : 'Export Excel'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Summary Profile Header */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-3.5 sm:p-4 col-span-2 sm:col-span-1">
          <p className="text-xs uppercase font-medium text-muted-foreground">Driving Licence (NTSA)</p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="font-mono text-base font-bold text-foreground">{driver.licence_no}</span>
            {licenceExpired ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-destructive/10 text-destructive border border-destructive/30">
                <AlertTriangle className="h-3 w-3" />
                <span>Expired {formatDate(driver.licence_expiry)}</span>
              </span>
            ) : licenceExpiringSoon ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-warning-bg text-warning-foreground border border-warning/30">
                <AlertTriangle className="h-3 w-3" />
                <span>Expires in {licenceDays}d ({formatDate(driver.licence_expiry)})</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-success-bg text-success-foreground border border-success/30">
                <FileCheck className="h-3 w-3" />
                <span>Valid to {formatDate(driver.licence_expiry)}</span>
              </span>
            )}
          </div>
          {driver.id_number && (
            <p className="text-xs text-muted-foreground mt-1.5 font-mono">ID: {driver.id_number}</p>
          )}
          {driver.port_pass_expiry && (
            <div className="mt-2 pt-2 border-t border-border/60 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                Port Pass{driver.port_pass_no ? ` (${driver.port_pass_no})` : ''}:
              </span>
              {portPassExpired ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-destructive/15 text-destructive border border-destructive/30">
                  <AlertTriangle className="h-3 w-3" />
                  <span>Expired {formatDate(driver.port_pass_expiry)}</span>
                </span>
              ) : portPassExpiringSoon ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-destructive/15 text-destructive border border-destructive/30">
                  <AlertTriangle className="h-3 w-3" />
                  <span>Renew in {portPassDays}d ({formatDate(driver.port_pass_expiry)})</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-success-bg text-success-foreground border border-success/30">
                  <FileCheck className="h-3 w-3" />
                  <span>Valid to {formatDate(driver.port_pass_expiry)}</span>
                </span>
              )}
            </div>
          )}
        </Card>

        <Card className="p-3.5 sm:p-4">
          <p className="text-xs uppercase font-medium text-muted-foreground">Total Mileage</p>
          <p className="text-xl sm:text-2xl font-bold text-foreground mt-1 tabular-nums">
            {formatKm(driver.total_mileage_km ?? 0)}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Total distance driven</p>
        </Card>

        <Card className="p-3.5 sm:p-4">
          <p className="text-xs uppercase font-medium text-muted-foreground">Trips Logged</p>
          <p className="text-xl sm:text-2xl font-bold text-primary mt-1 tabular-nums">
            {driver.trips?.length ?? 0}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Assigned dispatches</p>
        </Card>

        <Card className="p-3.5 sm:p-4 col-span-2 sm:col-span-1">
          <p className="text-xs uppercase font-medium text-muted-foreground">Advances Accounted</p>
          <p className="text-xl sm:text-2xl font-bold text-foreground mt-1 tabular-nums">
            {driver.advances?.length ?? 0}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Recorded cash settlements</p>
        </Card>
      </div>

      {/* Tabs: Trips, Advances & History */}
      <Tabs defaultValue="trips" className="w-full">
        <TabsList className="flex items-center justify-start overflow-x-auto no-scrollbar w-full max-w-md h-auto p-1 gap-1 text-xs sm:grid sm:grid-cols-3 sm:h-10">
          <TabsTrigger value="trips" className="shrink-0 whitespace-nowrap">Trips Made ({driver.trips?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="advances" className="shrink-0 whitespace-nowrap">Advances ({driver.advances?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="history" className="shrink-0 whitespace-nowrap">History</TabsTrigger>
        </TabsList>

        {/* Trips Made Tab */}
        <TabsContent value="trips" className="mt-4">
          <Card>
            <CardHeader className="p-4 sm:p-6 pb-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <CardTitle className="text-base sm:text-lg">Completed &amp; Active Trips for {driver.name}</CardTitle>
                {hasTripFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs self-start sm:self-auto"
                    onClick={() => {
                      setTripSearch('');
                      setTripStatusFilter('all');
                      setTripMonthFilter('all');
                      setTripYearFilter('all');
                      setTripPage(1);
                    }}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search ref, route, truck, client..."
                    value={tripSearch}
                    onChange={(e) => { setTripSearch(e.target.value); setTripPage(1); }}
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <select
                  value={tripStatusFilter}
                  onChange={(e) => { setTripStatusFilter(e.target.value); setTripPage(1); }}
                  className="h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
                >
                  <option value="all">All statuses</option>
                  <option value="planned">Planned</option>
                  <option value="in_transit">In Transit</option>
                  <option value="delivered">Delivered</option>
                  <option value="invoiced">Invoiced</option>
                  <option value="paid">Paid</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <select
                  value={tripMonthFilter}
                  onChange={(e) => { setTripMonthFilter(e.target.value); setTripPage(1); }}
                  className="h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
                >
                  <option value="all">All months</option>
                  {monthOptions.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
                <select
                  value={tripYearFilter}
                  onChange={(e) => { setTripYearFilter(e.target.value); setTripPage(1); }}
                  className="h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
                >
                  <option value="all">All years</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>{y}</option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile View: Cards */}
              <div className="sm:hidden divide-y divide-border">
                {pagedTrips.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    {hasTripFilters ? 'No trips match the selected filters.' : 'No trips assigned yet.'}
                  </div>
                ) : (
                  pagedTrips.map((trip) => {
                    const tripMileage = getTripMileage(trip);
                    return (
                      <div key={trip.id} className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Link href={`/trips/${trip.id}`} className="font-mono font-bold text-primary text-sm hover:underline">
                            {trip.reference}
                          </Link>
                          <StatusBadge status={trip.status} />
                        </div>
                        <div className="text-xs">
                          <p className="font-semibold text-foreground">{trip.origin} → {trip.destination}</p>
                          <p className="text-[11px] text-muted-foreground">{formatDate(trip.start_date)}</p>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-border/50">
                          <div className="text-muted-foreground space-x-2">
                            <span>Truck: <span className="font-mono font-semibold text-foreground">{trip.truck?.reg_number || '—'}</span></span>
                            <span>•</span>
                            <span>Mileage: <span className="font-mono font-semibold text-foreground tabular-nums">{tripMileage > 0 ? formatKm(tripMileage) : '—'}</span></span>
                          </div>
                          <div className="text-right shrink-0">
                            <MoneyText amount={trip.agreed_rate} size="sm" />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {filteredTrips.length > 0 && (
                  <div className="p-3.5 bg-secondary/40 flex items-center justify-between text-xs font-semibold">
                    <span>Total ({filteredTrips.length} trips)</span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span>{formatKm(filteredTripsMileage)}</span>
                      <MoneyText amount={filteredTripsRevenue} size="sm" />
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop View: Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm min-w-[740px]">
                  <thead className="bg-secondary/60 text-muted-foreground text-xs uppercase border-y border-border">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">Trip Ref</th>
                      <th className="py-3 px-4 text-left font-medium">Route</th>
                      <th className="py-3 px-4 text-left font-medium">Truck</th>
                      <th className="py-3 px-4 text-left font-medium">Customer</th>
                      <th className="py-3 px-4 text-right font-medium">Mileage</th>
                      <th className="py-3 px-4 text-right font-medium">Rate (Revenue)</th>
                      <th className="py-3 px-4 text-center font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pagedTrips.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-xs text-muted-foreground">
                          {hasTripFilters ? 'No trips match the selected filters.' : 'No trips assigned yet.'}
                        </td>
                      </tr>
                    ) : (
                      pagedTrips.map((trip) => {
                        const tripMileage = getTripMileage(trip);
                        return (
                          <tr key={trip.id} className="hover:bg-muted/40 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-primary">
                              <Link href={`/trips/${trip.id}`} className="hover:underline">
                                {trip.reference}
                              </Link>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-foreground">{trip.origin} → {trip.destination}</p>
                              <p className="text-xs text-muted-foreground">{formatDate(trip.start_date)}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-foreground">
                              {trip.truck?.reg_number}
                            </td>
                            <td className="py-3 px-4 text-foreground">{trip.customer?.name}</td>
                            <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-foreground tabular-nums">
                              {tripMileage > 0 ? formatKm(tripMileage) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <MoneyText amount={trip.agreed_rate} size="base" />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <StatusBadge status={trip.status} />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {filteredTrips.length > 0 && (
                    <tfoot className="bg-secondary/50 border-t border-border font-semibold text-xs">
                      <tr>
                        <td colSpan={4} className="py-3 px-4 text-foreground">
                          Totals ({filteredTrips.length} {filteredTrips.length === 1 ? 'trip' : 'trips'})
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-foreground">
                          {formatKm(filteredTripsMileage)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <MoneyText amount={filteredTripsRevenue} size="base" />
                        </td>
                        <td className="py-3 px-4" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Trips Pagination Footer */}
              {filteredTrips.length > 0 && (
                <div className="flex flex-col lg:flex-row items-center justify-between gap-3 p-3.5 border-t border-border text-xs">
                  <p className="text-muted-foreground text-center lg:text-left">
                    Showing <span className="font-semibold text-foreground">{tripFrom}</span>–<span className="font-semibold text-foreground">{tripTo}</span> of{' '}
                    <span className="font-semibold text-foreground">{filteredTrips.length}</span> trips
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="text-muted-foreground">Rows</label>
                    <select
                      value={tripPerPage}
                      onChange={(e) => { setTripPerPage(Number(e.target.value)); setTripPage(1); }}
                      className="h-8 px-2 rounded-lg border border-input bg-card text-xs text-foreground"
                    >
                      {[10, 15, 25, 50].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeTripPage <= 1} onClick={() => setTripPage(1)} title="First page">
                      <ChevronsLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeTripPage <= 1} onClick={() => setTripPage((p) => Math.max(1, p - 1))} title="Previous page">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    {buildPageNumbers(safeTripPage, tripLastPage).map((p, idx) =>
                      p === '...' ? (
                        <span key={`tdots-${idx}`} className="px-1 text-muted-foreground">…</span>
                      ) : (
                        <Button
                          key={p}
                          size="sm"
                          variant={p === safeTripPage ? 'default' : 'outline'}
                          className="h-8 min-w-8 px-2 tabular-nums"
                          onClick={() => setTripPage(p)}
                        >
                          {p}
                        </Button>
                      )
                    )}
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeTripPage >= tripLastPage} onClick={() => setTripPage((p) => Math.min(tripLastPage, p + 1))} title="Next page">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeTripPage >= tripLastPage} onClick={() => setTripPage(tripLastPage)} title="Last page">
                      <ChevronsRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Advances History Tab */}
        <TabsContent value="advances" className="mt-4">
          <Card>
            <CardHeader className="p-4 sm:p-6 pb-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base sm:text-lg">Advance Settlement Trail</CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Audit history of allowances, accepted receipts, and cash returned
                  </CardDescription>
                </div>
                {hasAdvFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs self-start sm:self-auto"
                    onClick={() => { setAdvSearch(''); setAdvStatusFilter('all'); setAdvPage(1); }}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search trip ref..."
                    value={advSearch}
                    onChange={(e) => { setAdvSearch(e.target.value); setAdvPage(1); }}
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <select
                  value={advStatusFilter}
                  onChange={(e) => { setAdvStatusFilter(e.target.value); setAdvPage(1); }}
                  className="h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
                >
                  <option value="all">All statuses</option>
                  <option value="open">Open</option>
                  <option value="settled">Settled</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile View: Cards */}
              <div className="sm:hidden divide-y divide-border">
                {pagedAdvances.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    {hasAdvFilters ? 'No advances match the selected filters.' : 'No cash advances recorded for this driver.'}
                  </div>
                ) : (
                  pagedAdvances.map((adv) => (
                    <div key={adv.id} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {adv.trip_reference || 'Trip Settlement'}
                        </span>
                        <StatusBadge status={adv.status} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">1. Given</span>
                          <MoneyText amount={adv.amount_given} size="sm" />
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">2. Accepted</span>
                          <MoneyText amount={adv.expenses_accepted} variant="positive" size="sm" />
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">3. Returned</span>
                          <MoneyText amount={adv.amount_returned} size="sm" />
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block font-semibold">Balance Due</span>
                          <MoneyText
                            amount={adv.balance_remaining}
                            variant={adv.balance_remaining > 0 ? 'negative' : 'positive'}
                            size="sm"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
                {filteredAdvances.length > 0 && (
                  <div className="p-3.5 bg-secondary/40 flex items-center justify-between text-xs font-semibold">
                    <span>Total Balance ({filteredAdvances.length})</span>
                    <MoneyText amount={advTotals.balance} variant={advTotals.balance > 0 ? 'negative' : 'positive'} size="sm" />
                  </div>
                )}
              </div>

              {/* Desktop View: Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm min-w-[650px]">
                  <thead className="bg-secondary/60 text-muted-foreground text-xs uppercase border-y border-border">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">Trip Ref</th>
                      <th className="py-3 px-4 text-right font-medium">1. Advance Given</th>
                      <th className="py-3 px-4 text-right font-medium">2. Expenses Accepted</th>
                      <th className="py-3 px-4 text-right font-medium">3. Amount Returned</th>
                      <th className="py-3 px-4 text-right font-medium">Balance Due</th>
                      <th className="py-3 px-4 text-center font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pagedAdvances.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-xs text-muted-foreground">
                          {hasAdvFilters ? 'No advances match the selected filters.' : 'No cash advances recorded for this driver.'}
                        </td>
                      </tr>
                    ) : (
                      pagedAdvances.map((adv) => (
                        <tr key={adv.id} className="hover:bg-muted/40 transition-colors">
                          <td className="py-3 px-4 font-mono text-xs font-bold text-primary">
                            {adv.trip_reference || 'Trip'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <MoneyText amount={adv.amount_given} size="base" />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <MoneyText amount={adv.expenses_accepted} variant="positive" size="base" />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <MoneyText amount={adv.amount_returned} size="base" />
                          </td>
                          <td className="py-3 px-4 text-right font-bold">
                            <MoneyText
                              amount={adv.balance_remaining}
                              variant={adv.balance_remaining > 0 ? 'negative' : 'positive'}
                              size="base"
                            />
                          </td>
                          <td className="py-3 px-4 text-center">
                            <StatusBadge status={adv.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredAdvances.length > 0 && (
                    <tfoot className="bg-secondary/50 border-t border-border font-semibold text-xs">
                      <tr>
                        <td className="py-3 px-4 text-foreground">Totals ({filteredAdvances.length})</td>
                        <td className="py-3 px-4 text-right"><MoneyText amount={advTotals.given} size="base" /></td>
                        <td className="py-3 px-4 text-right"><MoneyText amount={advTotals.accepted} variant="positive" size="base" /></td>
                        <td className="py-3 px-4 text-right"><MoneyText amount={advTotals.returned} size="base" /></td>
                        <td className="py-3 px-4 text-right"><MoneyText amount={advTotals.balance} variant={advTotals.balance > 0 ? 'negative' : 'positive'} size="base" /></td>
                        <td className="py-3 px-4" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Advances Pagination Footer */}
              {filteredAdvances.length > 0 && (
                <div className="flex flex-col lg:flex-row items-center justify-between gap-3 p-3.5 border-t border-border text-xs">
                  <p className="text-muted-foreground text-center lg:text-left">
                    Showing <span className="font-semibold text-foreground">{advFrom}</span>–<span className="font-semibold text-foreground">{advTo}</span> of{' '}
                    <span className="font-semibold text-foreground">{filteredAdvances.length}</span> advances
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="text-muted-foreground">Rows</label>
                    <select
                      value={advPerPage}
                      onChange={(e) => { setAdvPerPage(Number(e.target.value)); setAdvPage(1); }}
                      className="h-8 px-2 rounded-lg border border-input bg-card text-xs text-foreground"
                    >
                      {[10, 15, 25, 50].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeAdvPage <= 1} onClick={() => setAdvPage(1)} title="First page">
                      <ChevronsLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeAdvPage <= 1} onClick={() => setAdvPage((p) => Math.max(1, p - 1))} title="Previous page">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    {buildPageNumbers(safeAdvPage, advLastPage).map((p, idx) =>
                      p === '...' ? (
                        <span key={`adots-${idx}`} className="px-1 text-muted-foreground">…</span>
                      ) : (
                        <Button
                          key={p}
                          size="sm"
                          variant={p === safeAdvPage ? 'default' : 'outline'}
                          className="h-8 min-w-8 px-2 tabular-nums"
                          onClick={() => setAdvPage(p)}
                        >
                          {p}
                        </Button>
                      )
                    )}
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeAdvPage >= advLastPage} onClick={() => setAdvPage((p) => Math.min(advLastPage, p + 1))} title="Next page">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 px-2" disabled={safeAdvPage >= advLastPage} onClick={() => setAdvPage(advLastPage)} title="Last page">
                      <ChevronsRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: History & Audit Timeline */}
        <TabsContent value="history" className="mt-4">
          <Card className="p-4">
            <CardHeader className="px-0 pt-0 pb-3">
              <CardTitle className="text-base">Driver Profile &amp; Licence Audit Trail</CardTitle>
              <CardDescription>
                Changes to phone, status, and compliance licence details.
              </CardDescription>
            </CardHeader>
            <HistoryTimeline auditableType="driver" auditableId={driver.id} />
          </Card>
        </TabsContent>
      </Tabs>

      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent side="right" className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[92vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Edit Driver</SheetTitle>
            <SheetDescription>Update driver profile, licence, and status.</SheetDescription>
          </SheetHeader>
          <form onSubmit={editForm.handleSubmit((d) => updateMutation.mutate(d))} className="space-y-4 py-4">
            <div>
              <label className="text-xs font-semibold block mb-1">Full Name</label>
              <Input {...editForm.register('name')} />
              {editForm.formState.errors.name && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.name.message}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Phone</label>
                <Input {...editForm.register('phone')} />
                {editForm.formState.errors.phone && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.phone.message}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">National ID Number</label>
                <Input placeholder="e.g. 28451234" {...editForm.register('id_number')} className="font-mono uppercase" />
                {editForm.formState.errors.id_number && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.id_number.message}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Licence #</label>
                <Input {...editForm.register('licence_no')} className="font-mono uppercase" />
                {editForm.formState.errors.licence_no && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.licence_no.message}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Licence Expiry</label>
                <Input type="date" {...editForm.register('licence_expiry')} />
                {editForm.formState.errors.licence_expiry && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.licence_expiry.message}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Port Pass # <span className="text-muted-foreground font-normal">(optional)</span></label>
                <Input placeholder="e.g. PP-DRV-2026" {...editForm.register('port_pass_no')} className="font-mono uppercase" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Port Pass Expiry</label>
                <Input type="date" {...editForm.register('port_pass_expiry')} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Status</label>
              <select {...editForm.register('status')} className="w-full h-10 px-3 rounded-lg border border-input bg-card text-sm">
                <option value="active">Active</option>
                <option value="on_trip">On Trip</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <SheetFooter className="mt-6 flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setEditOpen(false)} disabled={updateMutation.isPending}>Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto" disabled={updateMutation.isPending}>{updateMutation.isPending ? 'Saving...' : 'Save Changes'}</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle className="text-destructive">Remove Driver</DialogTitle>
            <DialogDescription>Remove {driver.name}? Drivers with trip history will be deactivated instead of permanently deleted.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDeleteOpen(false)} disabled={deleteMutation.isPending}>Cancel</Button>
            <Button variant="destructive" className="w-full sm:w-auto" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending}>{deleteMutation.isPending ? 'Removing...' : 'Remove Driver'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

