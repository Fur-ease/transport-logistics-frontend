'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { FileCheck, AlertTriangle, Pencil, Trash2, FileSpreadsheet } from 'lucide-react';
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
import { syncFinancialState } from '@/lib/liveSync';
import { formatDate, formatKm } from '@/lib/formatters';
import { Driver } from '@/types';

const driverSchema = z.object({
  name: z.string().min(3, 'Driver full name is required'),
  phone: z.string().min(10, 'Valid phone number required'),
  id_number: z.string().trim().max(50).optional().or(z.literal('')),
  licence_no: z.string().min(5, 'Valid driver licence number required'),
  licence_expiry: z.string().min(1, 'Licence expiry date required'),
  status: z.enum(['active', 'on_trip', 'on_leave', 'inactive']),
});
type DriverFormData = z.infer<typeof driverSchema>;

export default function DriverDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const driverId = params.id as string;
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState('all');
  const [exportYear, setExportYear] = useState('all');
  const [isExporting, setIsExporting] = useState(false);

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
            <Button size="sm" variant="outline" onClick={openEdit}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>
            <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 className="mr-1.5 h-3.5 w-3.5" />Delete</Button>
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
            <CardHeader className="p-4 sm:p-6 pb-3">
              <CardTitle className="text-base sm:text-lg">Completed &amp; Active Trips for {driver.name}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile View: Cards */}
              <div className="sm:hidden divide-y divide-border">
                {driver.trips?.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">No trips assigned yet.</div>
                ) : (
                  driver.trips?.map((trip) => {
                    const tripMileage =
                      trip.total_distance_km ??
                      (trip.end_odometer != null && trip.start_odometer != null && trip.end_odometer >= trip.start_odometer
                        ? trip.end_odometer - trip.start_odometer
                        : 0);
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
                    {driver.trips?.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-xs text-muted-foreground">
                          No trips assigned yet.
                        </td>
                      </tr>
                    ) : (
                      driver.trips?.map((trip) => {
                        const tripMileage =
                          trip.total_distance_km ??
                          (trip.end_odometer != null && trip.start_odometer != null && trip.end_odometer >= trip.start_odometer
                            ? trip.end_odometer - trip.start_odometer
                            : 0);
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
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Advances History Tab */}
        <TabsContent value="advances" className="mt-4">
          <Card>
            <CardHeader className="p-4 sm:p-6 pb-3">
              <CardTitle className="text-base sm:text-lg">Advance Settlement Trail</CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                Audit history of allowances, accepted receipts, and cash returned
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile View: Cards */}
              <div className="sm:hidden divide-y divide-border">
                {driver.advances?.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    No cash advances recorded for this driver.
                  </div>
                ) : (
                  driver.advances?.map((adv) => (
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
                    {driver.advances?.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-xs text-muted-foreground">
                          No cash advances recorded for this driver.
                        </td>
                      </tr>
                    ) : (
                      driver.advances?.map((adv) => (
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
                </table>
              </div>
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

