'use client';
import { syncFinancialState } from '@/lib/liveSync';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Building2, Plus, Search, Eye, Pencil, Trash2, MoreHorizontal, FileText, Copy, Phone, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { MoneyText } from '@/components/shared/MoneyText';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/Sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/lib/api';
import { openPaymentFollowUpEmail } from '@/lib/customerEmail';
import { useAuth } from '@/components/providers/AuthProvider';
import { formatKES } from '@/lib/formatters';
import { Customer } from '@/types';

const customerSchema = z.object({
  name: z.string().min(2, 'Customer / Corporate name is required'),
  phone: z.string().min(10, 'Valid phone contact is required'),
  email: z.string().email('Valid email address required').optional().or(z.literal('')),
  payment_terms_days: z.number().min(0).max(180),
});

type CustomerFormData = z.infer<typeof customerSchema>;

export default function CustomersPage() {
  const queryClient = useQueryClient();
  const { user, isOwner, isManager, isAccountant } = useAuth();
  const canManageCustomers = isOwner || isManager || isAccountant;
  const [search, setSearch] = useState('');
  const [hasBalance, setHasBalance] = useState('');
  const [page, setPage] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const { data, isLoading } = useQuery<{ data: Customer[]; meta?: any; summary?: any }>({
    queryKey: ['customers', search, hasBalance, page],
    queryFn: () => {
      const q = new URLSearchParams({ page: String(page), per_page: '15' });
      if (search.trim()) q.set('search', search.trim());
      if (hasBalance) q.set('has_balance', hasBalance);
      return api.get(`/customers?${q.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const customers = data?.data || [];
  const meta = data?.meta;
  const summary = data?.summary;

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CustomerFormData>({
    resolver: zodResolver(customerSchema),
    defaultValues: { payment_terms_days: 30 },
  });

  const editForm = useForm<CustomerFormData>({ resolver: zodResolver(customerSchema) });

  const createMutation = useMutation({
    mutationFn: (payload: CustomerFormData) => api.post('/customers', payload),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Customer registered successfully');
      setSheetOpen(false);
      reset({ name: '', phone: '', email: '', payment_terms_days: 30 });
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to register customer'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: CustomerFormData }) =>
      api.put(`/customers/${id}`, { ...payload, version: editingCustomer?.version }),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Customer updated successfully');
      setEditOpen(false);
      setEditingCustomer(null);
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to update customer'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/customers/${id}`),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Customer removed');
      setDeleteTarget(null);
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to remove customer'),
  });

  const openEdit = (cust: Customer) => {
    setEditingCustomer(cust);
    editForm.reset({
      name: cust.name || '',
      phone: cust.phone || '',
      email: cust.email || '',
      payment_terms_days: cust.payment_terms_days ?? 30,
    });
    setEditOpen(true);
  };

  const copyText = async (label: string, value?: string | null) => {
    if (!value) { toast.error(`No ${label.toLowerCase()} to copy`); return; }
    try { await navigator.clipboard.writeText(value); toast.success(`${label} copied`); }
    catch { toast.error(`Failed to copy ${label.toLowerCase()}`); }
  };

  const handlePaymentFollowUp = async (cust: Customer) => {
    try {
      await openPaymentFollowUpEmail(cust, user?.organization?.name);
      toast.success('Account statement downloaded — attach it to the payment follow-up draft.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to prepare payment follow-up email');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers & Receivables"
        description="Accounts directory, credit terms, billed totals, payments received, and balances owed."
        actions={
          canManageCustomers ? (
            <Button onClick={() => setSheetOpen(true)} size="sm">
              <Plus className="mr-1.5 h-4 w-4" />
              <span>Add Customer</span>
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground leading-tight">Total Corporate Clients</p>
          <p className="text-lg sm:text-2xl font-bold text-foreground mt-1 tabular-nums">{summary?.total_customers ?? meta?.total ?? customers.length}</p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground leading-tight">Total Invoiced (KES)</p>
          <p className="text-sm sm:text-xl lg:text-2xl font-bold text-primary mt-1 tabular-nums leading-tight">{formatKES(summary?.total_invoiced ?? 0)}</p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground leading-tight">Total Paid (KES)</p>
          <p className="text-sm sm:text-xl lg:text-2xl font-bold text-success mt-1 tabular-nums leading-tight">{formatKES(summary?.total_paid ?? 0)}</p>
        </Card>
        <Card className="p-3.5 sm:p-4 border-destructive/30">
          <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-destructive leading-tight">Total Outstanding Receivables</p>
          <p className="text-sm sm:text-xl lg:text-2xl font-bold text-destructive mt-1 tabular-nums leading-tight">{formatKES(summary?.total_owed ?? 0)}</p>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name, phone, email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="pl-9 h-9 text-xs w-full"
          />
        </div>
        <select
          value={hasBalance}
          onChange={(e) => { setHasBalance(e.target.value); setPage(1); }}
          className="h-9 rounded-md border border-input bg-card px-2 text-xs text-foreground w-full sm:w-auto"
        >
          <option value="">All balances</option>
          <option value="yes">Has balance</option>
          <option value="no">No balance</option>
        </select>
        {(search || hasBalance) && (
          <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setHasBalance(''); setPage(1); }} className="w-full sm:w-fit">Clear</Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
        </div>
      ) : customers.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-8 w-8" />}
          title="No customers found"
          description={search || hasBalance ? 'No client matches your filters.' : 'Add your first customer to bill trips.'}
          actionLabel="Add Customer"
          onAction={() => setSheetOpen(true)}
        />
      ) : (
        <>
          <div className="block sm:hidden divide-y divide-border rounded-xl border border-border bg-card shadow-card overflow-hidden">
            {customers.map((cust) => (
              <div key={cust.id} className="p-4 space-y-3 hover:bg-muted/40 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/customers/${cust.id}`} className="font-bold text-foreground text-sm hover:text-primary hover:underline block truncate">{cust.name}</Link>
                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      {cust.phone && <a href={`tel:${cust.phone}`} className="hover:underline text-primary">{cust.phone}</a>}
                      {cust.email && <a href={`mailto:${cust.email}`} className="hover:underline">{cust.email}</a>}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0 shrink-0" aria-label="Open actions"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem asChild><Link href={`/customers/${cust.id}`}><Eye className="mr-2 h-4 w-4" />View details</Link></DropdownMenuItem>
                      {canManageCustomers && <DropdownMenuItem onClick={() => openEdit(cust)}><Pencil className="mr-2 h-4 w-4" />Edit customer</DropdownMenuItem>}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild><Link href={`/invoices?customer_id=${cust.id}`}><FileText className="mr-2 h-4 w-4" />View invoices</Link></DropdownMenuItem>
                      <DropdownMenuItem onClick={() => copyText('Phone number', cust.phone)}><Copy className="mr-2 h-4 w-4" />Copy phone</DropdownMenuItem>
                      {cust.phone && <DropdownMenuItem asChild><a href={`tel:${cust.phone}`}><Phone className="mr-2 h-4 w-4" />Call</a></DropdownMenuItem>}
                      {cust.email && <DropdownMenuItem onSelect={(e) => { e.preventDefault(); void handlePaymentFollowUp(cust); }}><Mail className="mr-2 h-4 w-4" />Email Payment Follow-Up</DropdownMenuItem>}
                      {isOwner && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => setDeleteTarget(cust)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-secondary border border-border text-[11px] font-medium">{cust.payment_terms_days}d terms</span>
                  <span className="text-[11px] text-muted-foreground">{cust.total_trips ?? 0} trips</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-border/50">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Total Billed</span>
                    <span className="font-mono font-semibold text-foreground">{formatKES(cust.total_invoiced)}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Total Paid</span>
                    <span className="font-mono font-semibold text-success">{formatKES(cust.total_paid)}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Balance Owed</span>
                    <MoneyText amount={cust.balance_owed} variant={cust.balance_owed && cust.balance_owed > 0 ? 'negative' : 'muted'} size="sm" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden sm:block overflow-x-auto rounded-xl border border-border bg-card shadow-card">
            <table className="w-full text-sm min-w-[860px]">
              <thead className="bg-secondary/60 text-muted-foreground text-xs uppercase border-b border-border">
                <tr>
                  <th className="py-3 px-4 text-left font-medium">Customer</th>
                  <th className="py-3 px-4 text-left font-medium">Terms</th>
                  <th className="py-3 px-4 text-right font-medium">Total Billed</th>
                  <th className="py-3 px-4 text-right font-medium">Total Paid</th>
                  <th className="py-3 px-4 text-right font-semibold text-destructive">Balance Owed</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customers.map((cust) => (
                  <tr key={cust.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <Link href={`/customers/${cust.id}`} className="font-semibold text-foreground text-sm hover:text-primary hover:underline">{cust.name}</Link>
                      <p className="text-xs text-muted-foreground">{cust.phone}{cust.email ? ` · ${cust.email}` : ''}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-secondary border border-border font-medium">{cust.payment_terms_days} days</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-foreground">{formatKES(cust.total_invoiced)}</td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-success">{formatKES(cust.total_paid)}</td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold">
                      <MoneyText amount={cust.balance_owed} variant={cust.balance_owed && cust.balance_owed > 0 ? 'negative' : 'muted'} size="base" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="Open actions"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem asChild><Link href={`/customers/${cust.id}`}><Eye className="mr-2 h-4 w-4" />View details</Link></DropdownMenuItem>
                          {canManageCustomers && <DropdownMenuItem onClick={() => openEdit(cust)}><Pencil className="mr-2 h-4 w-4" />Edit customer</DropdownMenuItem>}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem asChild><Link href={`/invoices?customer_id=${cust.id}`}><FileText className="mr-2 h-4 w-4" />View invoices</Link></DropdownMenuItem>
                          <DropdownMenuItem onClick={() => copyText('Phone number', cust.phone)}><Copy className="mr-2 h-4 w-4" />Copy phone</DropdownMenuItem>
                          {cust.phone && <DropdownMenuItem asChild><a href={`tel:${cust.phone}`}><Phone className="mr-2 h-4 w-4" />Call</a></DropdownMenuItem>}
                          {cust.email && <DropdownMenuItem onSelect={(e) => { e.preventDefault(); void handlePaymentFollowUp(cust); }}><Mail className="mr-2 h-4 w-4" />Email Payment Follow-Up</DropdownMenuItem>}
                          {isOwner && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setDeleteTarget(cust)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-col sm:flex-row items-center justify-between p-3 border-t border-border text-xs gap-2">
              <span className="text-muted-foreground text-center sm:text-left">Page {meta?.current_page ?? page} of {meta?.last_page ?? 1} · {meta?.total ?? customers.length} customers</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={(meta?.current_page ?? page) <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Prev</Button>
                <Button size="sm" variant="outline" disabled={(meta?.current_page ?? page) >= (meta?.last_page ?? 1)} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </div>
        </>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[92vh] sm:max-h-none overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Add Customer Account</SheetTitle>
            <SheetDescription>Register a corporate shipper, manufacturer, or cargo consignor.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="space-y-4 py-4">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Company / Client Name</label>
              <Input placeholder="e.g. Bidco Africa Ltd" {...register('name')} />
              {errors.name && <p className="text-[11px] text-destructive mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Phone Number</label>
              <Input placeholder="+2547..." {...register('phone')} />
              {errors.phone && <p className="text-[11px] text-destructive mt-1">{errors.phone.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Email Address</label>
              <Input type="email" placeholder="billing@client.com" {...register('email')} />
              {errors.email && <p className="text-[11px] text-destructive mt-1">{errors.email.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Payment Credit Terms (Days)</label>
              <Input type="number" {...register('payment_terms_days', { valueAsNumber: true })} />
              <p className="text-[11px] text-muted-foreground mt-1">Default is 30 days credit.</p>
            </div>
            <SheetFooter className="mt-6 flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setSheetOpen(false)} disabled={createMutation.isPending}>Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto" disabled={createMutation.isPending}>{createMutation.isPending ? 'Saving...' : 'Save Customer'}</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet open={editOpen} onOpenChange={(o) => { setEditOpen(o); if (!o) setEditingCustomer(null); }}>
        <SheetContent side="right" className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[92vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Edit Customer</SheetTitle>
            <SheetDescription>Update customer contact and credit terms.</SheetDescription>
          </SheetHeader>
          <form onSubmit={editForm.handleSubmit((d) => editingCustomer && updateMutation.mutate({ id: editingCustomer.id, payload: d }))} className="space-y-4 py-4">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Company / Client Name</label>
              <Input {...editForm.register('name')} />
              {editForm.formState.errors.name && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.name.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Phone Number</label>
              <Input {...editForm.register('phone')} />
              {editForm.formState.errors.phone && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.phone.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Email Address</label>
              <Input type="email" {...editForm.register('email')} />
              {editForm.formState.errors.email && <p className="text-[11px] text-destructive mt-1">{editForm.formState.errors.email.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Payment Credit Terms (Days)</label>
              <Input type="number" {...editForm.register('payment_terms_days', { valueAsNumber: true })} />
            </div>
            <SheetFooter className="mt-6 flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setEditOpen(false)} disabled={updateMutation.isPending}>Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto" disabled={updateMutation.isPending}>{updateMutation.isPending ? 'Saving...' : 'Save Changes'}</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle className="text-destructive">Remove Customer</DialogTitle>
            <DialogDescription>
              {deleteTarget ? `Remove ${deleteTarget.name}? Customers with trips or invoices cannot be deleted.` : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDeleteTarget(null)} disabled={deleteMutation.isPending}>Cancel</Button>
            <Button variant="destructive" className="w-full sm:w-auto" onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? 'Removing...' : 'Remove Customer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
