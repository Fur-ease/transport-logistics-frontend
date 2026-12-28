'use client';
import { syncFinancialState } from '@/lib/liveSync';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Users,
  Plus,
  Search,
  ArrowUpRight,
  Phone,
  CreditCard,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Trash2,
  Eye,
  FileSpreadsheet,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardContent } from '@/components/ui/Card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/Sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { api, downloadProtectedApiFile } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { formatDate, formatKm } from '@/lib/formatters';
import { Driver } from '@/types';

const driverSchema = z.object({
  name: z.string().min(3, 'Driver full name is required'),
  phone: z.string().min(10, 'Valid phone number required (e.g. +2547...)'),
  id_number: z.string().trim().min(4, 'National ID / Passport number is required').max(50),
  licence_no: z.string().min(5, 'Valid driver licence number required'),
  licence_expiry: z.string().min(1, 'Licence expiry date required'),
  port_pass_no: z.string().trim().max(100).optional().or(z.literal('')),
  port_pass_expiry: z.string().optional().or(z.literal('')),
  status: z.enum(['active', 'on_trip', 'on_leave', 'inactive']),
});

const editDriverSchema = driverSchema.extend({
  id_number: z.string().trim().max(50).optional().or(z.literal('')),
});

type DriverFormData = z.infer<typeof driverSchema>;
type EditDriverFormData = z.infer<typeof editDriverSchema>;

export default function DriversPage() {
  const queryClient = useQueryClient();
  const { isOwner, isManager } = useAuth();
  const canManage = isOwner || isManager;
  const [statusFilter, setStatusFilter] = useState('all');
  const [licenseFilter, setLicenseFilter] = useState('all');
  const [portPassFilter, setPortPassFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [sort, setSort] = useState('name');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Driver | null>(null);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const dateStr = new Date().toISOString().slice(0, 10);
      await downloadProtectedApiFile('/drivers/export', `drivers-${dateStr}.xlsx`, {
        status: statusFilter !== 'all' ? statusFilter : undefined,
        license_alert: licenseFilter !== 'all' ? licenseFilter : undefined,
        port_pass_alert: portPassFilter !== 'all' ? portPassFilter : undefined,
        search: search.trim() || undefined,
      });
      toast.success('Drivers exported to Excel (.xlsx)');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed to export drivers');
    } finally {
      setIsExporting(false);
    }
  };

  const { data, isLoading, isFetching } = useQuery<{ data: Driver[]; meta?: any; current_page?: number; last_page?: number; total?: number; from?: number | null; to?: number | null; per_page?: number; stats?: Record<string, number> }>({
    queryKey: ['drivers', statusFilter, licenseFilter, portPassFilter, search, page, perPage, sort, direction],
    queryFn: () => {
      const q = new URLSearchParams({ page: String(page), per_page: String(perPage), sort, direction });
      if (statusFilter !== 'all') q.set('status', statusFilter);
      if (licenseFilter !== 'all') q.set('license_alert', licenseFilter);
      if (portPassFilter !== 'all') q.set('port_pass_alert', portPassFilter);
      if (search.trim()) q.set('search', search.trim());
      return api.get(`/drivers?${q.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const drivers = data?.data || [];
  const meta = data?.meta ?? data;
  const stats = data?.stats;
  const currentPage = meta?.current_page ?? page;
  const lastPage = meta?.last_page ?? 1;
  const totalDrivers = meta?.total ?? drivers.length;
  const fromRow = meta?.from ?? (drivers.length ? (currentPage - 1) * perPage + 1 : 0);
  const toRow = meta?.to ?? (drivers.length ? fromRow + drivers.length - 1 : 0);
  const hasActiveFilters = Boolean(search) || statusFilter !== 'all' || licenseFilter !== 'all' || portPassFilter !== 'all' || sort !== 'name' || direction !== 'asc';
  const resetFilters = () => {
    setSearch(''); setStatusFilter('all'); setLicenseFilter('all'); setPortPassFilter('all');
    setSort('name'); setDirection('asc'); setPage(1);
  };

  const pageNumbers = React.useMemo(() => {
    const pages: (number | '...')[] = [];
    const total = lastPage;
    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');
      for (let i = Math.max(2, currentPage - 1); i <= Math.min(total - 1, currentPage + 1); i++) pages.push(i);
      if (currentPage < total - 2) pages.push('...');
      pages.push(total);
    }
    return pages;
  }, [currentPage, lastPage]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DriverFormData>({
    resolver: zodResolver(driverSchema),
    defaultValues: { status: 'active' },
  });

  const editForm = useForm<EditDriverFormData>({
    resolver: zodResolver(editDriverSchema),
  });

  const createMutation = useMutation({
    mutationFn: (newDriver: DriverFormData) => api.post('/drivers', newDriver),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Driver registered successfully');
      setSheetOpen(false);
      reset({ name: '', phone: '', id_number: '', licence_no: '', licence_expiry: '', status: 'active' });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to register driver');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: EditDriverFormData }) =>
      api.put(`/drivers/${id}`, { ...payload, version: editingDriver?.version }),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Driver updated successfully');
      setEditOpen(false);
      setEditingDriver(null);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to update driver');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete<{ message?: string; action_taken?: string }>(`/drivers/${id}`),
    onSuccess: async (res) => {
      await syncFinancialState(queryClient);
      toast.success(res?.message || 'Driver removed');
      setDeleteTarget(null);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to remove driver');
    },
  });

  const openEdit = (driver: Driver) => {
    setEditingDriver(driver);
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

  const getLicenceAlert = (expiryStr: string) => {
    const days = Math.ceil((new Date(expiryStr).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    if (days <= 0) return { label: 'Expired', cls: 'bg-destructive/10 text-destructive border-destructive/30' };
    if (days <= 30) return { label: `Renew Soon (${days}d)`, cls: 'bg-warning-bg text-warning-foreground border-warning/30' };
    return null;
  };

  const getPortPassAlert = (expiryStr?: string | null) => {
    if (!expiryStr) return null;
    const days = Math.ceil((new Date(expiryStr).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    if (days <= 0) return { label: 'Port Pass Expired', isRed: true, cls: 'bg-destructive/15 text-destructive border-destructive/30' };
    if (days <= 30) return { label: `Port Pass Due (${days}d)`, isRed: true, cls: 'bg-destructive/15 text-destructive border-destructive/30' };
    return { label: 'Valid', isRed: false, cls: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Drivers Roster"
        description="Driver assignments, valid commercial driving licences (NTSA), trip history and advance settlement."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="h-8 px-3 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm border-0"
            >
              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
            </Button>
            {canManage && (
              <Button onClick={() => setSheetOpen(true)} size="sm">
                <Plus className="mr-1.5 h-4 w-4" />
                <span>Add Driver</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Toolbar & Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search name, phone, licence..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-9 h-9 text-xs w-full"
            />
          </div>
          <select
            value={licenseFilter}
            onChange={(e) => { setLicenseFilter(e.target.value); setPage(1); }}
            className="h-9 w-full sm:w-auto rounded-md border border-input bg-card px-2 text-xs text-foreground"
          >
            <option value="all">All license statuses</option>
            <option value="expired">Expired</option>
            <option value="expiring_soon">Expiring within 30 days</option>
            <option value="valid">Valid (&gt;30 days)</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setFiltersOpen((v) => !v)}
            className="h-9 w-full sm:w-auto text-xs"
          >
            <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
            Sort & Filters
            {(sort !== 'name' || direction !== 'asc') && <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />}
          </Button>
          {hasActiveFilters && (
            <Button
              size="sm"
              variant="ghost"
              onClick={resetFilters}
              className="w-full sm:w-auto text-xs"
            >
              Clear filters
            </Button>
          )}
        </div>
        {filtersOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-xl border border-border bg-card">
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Driver Status</label>
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="w-full h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="on_trip">On Trip</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Licence Status</label>
              <select
                value={licenseFilter}
                onChange={(e) => { setLicenseFilter(e.target.value); setPage(1); }}
                className="w-full h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
              >
                <option value="all">All licence statuses</option>
                <option value="expired">Expired</option>
                <option value="expiring_soon">Expiring within 30 days</option>
                <option value="valid">Valid (&gt;30 days)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Port Pass Status</label>
              <select
                value={portPassFilter}
                onChange={(e) => { setPortPassFilter(e.target.value); setPage(1); }}
                className="w-full h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
              >
                <option value="all">All port passes</option>
                <option value="alert">Expired / Due (&le;30d)</option>
                <option value="expired">Expired</option>
                <option value="expiring_soon">Expiring within 30 days</option>
                <option value="valid">Valid (&gt;30 days)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Sort By</label>
              <select
                value={sort}
                onChange={(e) => { setSort(e.target.value); setPage(1); }}
                className="w-full h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
              >
                <option value="name">Driver name</option>
                <option value="licence_expiry">Licence expiry date</option>
                <option value="port_pass_expiry">Port pass expiry date</option>
                <option value="completed_trips">Trips made</option>
                <option value="total_mileage_km">Total mileage</option>
                <option value="status">Status</option>
                <option value="created_at">Date registered</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Order</label>
              <select
                value={direction}
                onChange={(e) => { setDirection(e.target.value as 'asc' | 'desc'); setPage(1); }}
                className="w-full h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
              >
                <option value="asc">Ascending (A-Z / lowest first)</option>
                <option value="desc">Descending (Z-A / highest first)</option>
              </select>
            </div>
          </div>
        )}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          {['all', 'active', 'on_trip', 'on_leave', 'inactive'].map((st) => (
            <button
              key={st}
              onClick={() => { setStatusFilter(st); setPage(1); }}
              className={`px-3 py-1.5 rounded-full capitalize font-medium transition-colors border cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-primary text-white border-primary font-semibold shadow-sm'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground'
              }`}
            >
              {st.replace('_', ' ')}
              {stats && <span className={`ml-1.5 ${statusFilter === st ? 'opacity-90' : 'text-muted-foreground'}`}>{stats[st] ?? 0}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Table view */}
      {isLoading ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : drivers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-8 w-8" />}
          title="No drivers found"
          description={search ? 'No driver matches your search query.' : 'Add your first driver to the team.'}
          actionLabel={canManage ? 'Add Driver' : undefined}
          onAction={canManage ? () => setSheetOpen(true) : undefined}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
          {/* Mobile Cards View (sm:hidden) */}
          <div className="sm:hidden divide-y divide-border">
            {drivers.map((driver) => {
              const licenceAlert = getLicenceAlert(driver.licence_expiry);
              const ppAlert = getPortPassAlert(driver.port_pass_expiry);
              return (
                <div key={driver.id} className={`p-3.5 space-y-2.5 ${ppAlert?.isRed ? 'bg-destructive/5' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/drivers/${driver.id}`}
                        className="font-semibold text-sm text-foreground hover:text-primary hover:underline truncate block"
                      >
                        {driver.name}
                      </Link>
                      {driver.user && (
                        <p className="text-[10px] text-muted-foreground">Mobile App User</p>
                      )}
                    </div>
                    <StatusBadge status={driver.status} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs py-1">
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Phone</span>
                      <span className="font-mono text-foreground text-xs">{driver.phone}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">ID Number</span>
                      <span className="font-mono text-foreground text-xs">{driver.id_number || '—'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Licence #</span>
                      <span className="font-mono text-foreground text-xs">{driver.licence_no}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-border/50">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-muted-foreground tabular-nums text-[11px]">
                        Exp: {formatDate(driver.licence_expiry)}
                      </span>
                      {licenceAlert && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${licenceAlert.cls}`}>
                          <AlertTriangle className="h-2.5 w-2.5" />
                          <span>{licenceAlert.label}</span>
                        </span>
                      )}
                      {driver.port_pass_expiry && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${ppAlert?.cls ?? 'bg-secondary text-foreground border-border'}`}>
                          {ppAlert?.isRed && <AlertTriangle className="h-2.5 w-2.5" />}
                          <span>Port Pass: {formatDate(driver.port_pass_expiry)}{ppAlert?.isRed ? ` (${ppAlert.label})` : ''}</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20 tabular-nums">
                        {driver.completed_trips ?? 0} trips
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-secondary text-foreground border border-border tabular-nums">
                        {formatKm(driver.total_mileage_km ?? 0)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-border/40">
                    <Button asChild variant="outline" size="sm" className="h-7 text-xs px-2.5">
                      <Link href={`/drivers/${driver.id}`}>
                        <Eye className="h-3.5 w-3.5 mr-1" /> View
                      </Link>
                    </Button>
                    {canManage && (
                      <Button variant="outline" size="sm" className="h-7 text-xs px-2.5" onClick={() => openEdit(driver)}>
                        <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                      </Button>
                    )}
                    {isOwner && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2.5 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(driver)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (hidden sm:block) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead className="bg-secondary/60 text-muted-foreground text-xs uppercase border-b border-border">
                <tr>
                  <th className="py-3 px-4 text-left font-medium">Driver Name</th>
                  <th className="py-3 px-4 text-left font-medium">Phone & Contact</th>
                  <th className="py-3 px-4 text-left font-medium">ID Number</th>
                  <th className="py-3 px-4 text-left font-medium">Licence No</th>
                  <th className="py-3 px-4 text-left font-medium">Licence Expiry</th>
                  <th className="py-3 px-4 text-left font-medium">Port Pass</th>
                  <th className="py-3 px-4 text-center font-semibold text-primary">Trips Made</th>
                  <th className="py-3 px-4 text-right font-semibold text-foreground">Total Mileage</th>
                  <th className="py-3 px-4 text-center font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {drivers.map((driver) => {
                  const licenceAlert = getLicenceAlert(driver.licence_expiry);
                  const ppAlert = getPortPassAlert(driver.port_pass_expiry);

                  return (
                    <tr key={driver.id} className={`hover:bg-muted/40 transition-colors ${ppAlert?.isRed ? 'bg-destructive/5' : ''}`}>
                      <td className="py-3.5 px-4">
                        <Link
                          href={`/drivers/${driver.id}`}
                          className="font-semibold text-sm text-foreground hover:text-primary hover:underline"
                        >
                          {driver.name}
                        </Link>
                        {driver.user && (
                          <p className="text-[11px] text-muted-foreground">Mobile App User</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-foreground">
                        {driver.phone}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-foreground">
                        {driver.id_number || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-foreground">
                        {driver.licence_no}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted-foreground tabular-nums">
                            {formatDate(driver.licence_expiry)}
                          </span>
                          {licenceAlert && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${licenceAlert.cls}`}>
                              <AlertTriangle className="h-3 w-3" />
                              <span>{licenceAlert.label}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {driver.port_pass_expiry ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className={`tabular-nums ${ppAlert?.isRed ? 'text-destructive font-bold' : 'text-muted-foreground'}`}>
                                {formatDate(driver.port_pass_expiry)}
                              </span>
                              {ppAlert?.isRed && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-destructive/15 text-destructive border-destructive/30">
                                  <AlertTriangle className="h-3 w-3" />
                                  <span>{ppAlert.label}</span>
                                </span>
                              )}
                            </div>
                            {driver.port_pass_no && (
                              <p className="font-mono text-[10px] text-muted-foreground">{driver.port_pass_no}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 tabular-nums">
                          {driver.completed_trips ?? 0} completed
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-foreground tabular-nums">
                        {formatKm(driver.total_mileage_km ?? 0)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <StatusBadge status={driver.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button asChild variant="ghost" size="sm" title="View profile">
                            <Link href={`/drivers/${driver.id}`}><Eye className="h-4 w-4" /></Link>
                          </Button>
                          {canManage && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(driver)} title="Edit driver">
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          {isOwner && (
                            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(driver)} title="Delete/deactivate driver" className="text-destructive hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Footer: summary + rows per page + pagination */}
      {!isLoading && totalDrivers > 0 && (
        <div className="flex flex-col lg:flex-row items-center justify-between gap-3 px-1 text-xs">
          <p className="text-muted-foreground text-center lg:text-left">
            Showing <span className="font-semibold text-foreground">{fromRow}</span>–<span className="font-semibold text-foreground">{toRow}</span> of{' '}
            <span className="font-semibold text-foreground">{totalDrivers}</span> drivers
            {isFetching && <span className="ml-2 text-primary">Updating...</span>}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <label className="text-muted-foreground">Rows</label>
            <select
              value={perPage}
              onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}
              className="h-8 px-2 rounded-lg border border-input bg-card text-xs text-foreground"
            >
              {[10, 15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <Button size="sm" variant="outline" className="h-8 px-2" disabled={currentPage <= 1} onClick={() => setPage(1)} title="First page">
              <ChevronsLeft className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-2" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} title="Previous page">
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            {pageNumbers.map((p, idx) =>
              p === '...' ? (
                <span key={`dots-${idx}`} className="px-1 text-muted-foreground">…</span>
              ) : (
                <Button
                  key={p}
                  size="sm"
                  variant={p === currentPage ? 'default' : 'outline'}
                  className="h-8 min-w-8 px-2 tabular-nums"
                  onClick={() => setPage(p)}
                >
                  {p}
                </Button>
              )
            )}
            <Button size="sm" variant="outline" className="h-8 px-2" disabled={currentPage >= lastPage} onClick={() => setPage((p) => p + 1)} title="Next page">
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-2" disabled={currentPage >= lastPage} onClick={() => setPage(lastPage)} title="Last page">
              <ChevronsRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Add Driver Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[92vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Register Driver</SheetTitle>
            <SheetDescription>Add a commercial vehicle driver to the organization.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="space-y-4 py-4">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Full Name</label>
              <Input placeholder="e.g. Peter Ochieng" {...register('name')} />
              {errors.name && <p className="text-[11px] text-destructive mt-1">{errors.name.message}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Phone Number</label>
                <Input placeholder="+2547..." {...register('phone')} />
                {errors.phone && <p className="text-[11px] text-destructive mt-1">{errors.phone.message}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">National ID Number</label>
                <Input placeholder="e.g. 28451234" {...register('id_number')} className="font-mono uppercase" />
                {errors.id_number && <p className="text-[11px] text-destructive mt-1">{errors.id_number.message}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Driving Licence #</label>
                <Input placeholder="DL-884219A" {...register('licence_no')} className="font-mono uppercase" />
                {errors.licence_no && <p className="text-[11px] text-destructive mt-1">{errors.licence_no.message}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Licence Expiry</label>
                <Input type="date" {...register('licence_expiry')} />
                {errors.licence_expiry && <p className="text-[11px] text-destructive mt-1">{errors.licence_expiry.message}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Port Pass # <span className="text-muted-foreground font-normal">(optional)</span></label>
                <Input placeholder="e.g. PP-DRV-2026" {...register('port_pass_no')} className="font-mono uppercase" />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Port Pass Expiry</label>
                <Input type="date" {...register('port_pass_expiry')} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Status</label>
              <select {...register('status')} className="w-full h-10 px-3 rounded-lg border border-input bg-card text-sm text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-primary">
                <option value="active">Active</option>
                <option value="on_trip">On Trip</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <SheetFooter className="mt-6 flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setSheetOpen(false)} disabled={createMutation.isPending}>Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto" disabled={createMutation.isPending}>{createMutation.isPending ? 'Saving...' : 'Register Driver'}</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Edit Driver Sheet */}
      <Sheet open={editOpen} onOpenChange={(o) => { setEditOpen(o); if (!o) setEditingDriver(null); }}>
        <SheetContent side="right" className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[92vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Edit Driver</SheetTitle>
            <SheetDescription>Update driver profile, licence, and status.</SheetDescription>
          </SheetHeader>
          <form onSubmit={editForm.handleSubmit((d) => editingDriver && updateMutation.mutate({ id: editingDriver.id, payload: d }))} className="space-y-4 py-4">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Full Name</label>
              <Input {...editForm.register('name')} />
              {editForm.formState.errors.name && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.name.message}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Phone Number</label>
                <Input {...editForm.register('phone')} />
                {editForm.formState.errors.phone && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.phone.message}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">National ID Number</label>
                <Input placeholder="e.g. 28451234" {...editForm.register('id_number')} className="font-mono uppercase" />
                {editForm.formState.errors.id_number && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.id_number.message}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Driving Licence #</label>
                <Input {...editForm.register('licence_no')} className="font-mono uppercase" />
                {editForm.formState.errors.licence_no && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.licence_no.message}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Licence Expiry</label>
                <Input type="date" {...editForm.register('licence_expiry')} />
                {editForm.formState.errors.licence_expiry && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.licence_expiry.message}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Port Pass # <span className="text-muted-foreground font-normal">(optional)</span></label>
                <Input placeholder="e.g. PP-DRV-2026" {...editForm.register('port_pass_no')} className="font-mono uppercase" />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">Port Pass Expiry</label>
                <Input type="date" {...editForm.register('port_pass_expiry')} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Status</label>
              <select {...editForm.register('status')} className="w-full h-10 px-3 rounded-lg border border-input bg-card text-sm text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-primary">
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

      {/* Delete/Deactivate Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle className="text-destructive">Remove Driver</DialogTitle>
            <DialogDescription>
              {deleteTarget ? `Remove ${deleteTarget.name}? Drivers with trip history will be deactivated instead of permanently deleted.` : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDeleteTarget(null)} disabled={deleteMutation.isPending}>Cancel</Button>
            <Button variant="destructive" className="w-full sm:w-auto" onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? 'Removing...' : 'Remove Driver'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

