'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { Pencil, Trash2, Phone, Mail, FileText } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { MoneyText } from '@/components/shared/MoneyText';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { HistoryTimeline } from '@/components/shared/HistoryTimeline';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/Sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/lib/api';
import { openPaymentFollowUpEmail } from '@/lib/customerEmail';
import { syncFinancialState } from '@/lib/liveSync';
import { useAuth } from '@/components/providers/AuthProvider';
import { formatDate, formatKES } from '@/lib/formatters';
import { Customer, Invoice, Trip } from '@/types';

const customerSchema = z.object({
  name: z.string().min(2, 'Customer / Corporate name is required'),
  phone: z.string().min(10, 'Valid phone contact is required'),
  email: z.string().email('Valid email address required').optional().or(z.literal('')),
  payment_terms_days: z.number().min(0).max(180),
});
type CustomerFormData = z.infer<typeof customerSchema>;

export default function CustomerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const id = params.id as string;
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [invPage, setInvPage] = useState(1);
  const [tripPage, setTripPage] = useState(1);
  const invPerPage = 10;
  const tripPerPage = 10;

  const { data, isLoading } = useQuery<{ data: Customer & { trips?: Trip[]; invoices?: Invoice[] } }>({
    queryKey: ['customer', id],
    queryFn: () => api.get(`/customers/${id}`),
  });
  const customer = data?.data;
  const form = useForm<CustomerFormData>({ resolver: zodResolver(customerSchema) });

  const invoices = (customer?.invoices as Invoice[] | undefined) || [];
  const trips = (customer?.trips as Trip[] | undefined) || [];
  const totals = invoices.reduce((acc, inv) => {
    const amount = Number(inv.amount || 0);
    const paid = Number(inv.total_paid || 0);
    const credited = Number(inv.total_credited || 0);
    const balance = Math.max(0, amount - credited - paid);
    acc.invoiced += amount;
    acc.paid += paid;
    acc.balance += balance;
    return acc;
  }, { invoiced: 0, paid: 0, balance: 0 });
  const invTotalPages = Math.max(1, Math.ceil(invoices.length / invPerPage));
  const tripTotalPages = Math.max(1, Math.ceil(trips.length / tripPerPage));
  const safeInvPage = Math.min(invPage, invTotalPages);
  const safeTripPage = Math.min(tripPage, tripTotalPages);
  const pagedInvoices = invoices.slice((safeInvPage - 1) * invPerPage, safeInvPage * invPerPage);
  const pagedTrips = trips.slice((safeTripPage - 1) * tripPerPage, safeTripPage * tripPerPage);

  const updateMutation = useMutation({
    mutationFn: (payload: CustomerFormData) => api.put(`/customers/${id}`, { ...payload, version: customer?.version }),
    onSuccess: async () => {
      await syncFinancialState(queryClient);
      toast.success('Customer updated');
      setEditOpen(false);
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to update customer'),
  });
  const deleteMutation = useMutation({
    mutationFn: () => api.delete<{ message?: string }>(`/customers/${id}`),
    onSuccess: async (res) => {
      await syncFinancialState(queryClient);
      toast.success(res?.message || 'Customer removed');
      setDeleteOpen(false);
      router.push('/customers');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to remove customer'),
  });

  const openEdit = () => {
    if (!customer) return;
    form.reset({
      name: customer.name || '',
      phone: customer.phone || '',
      email: customer.email || '',
      payment_terms_days: customer.payment_terms_days ?? 30,
    });
    setEditOpen(true);
  };

  const handlePaymentFollowUp = async () => {
    if (!customer) return;
    try {
      await openPaymentFollowUpEmail(
        { id: customer.id, name: customer.name, email: customer.email, balance_owed: totals.balance },
        user?.organization?.name
      );
      toast.success('Account statement downloaded — attach it to the payment follow-up draft.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to prepare payment follow-up email');
    }
  };

  if (isLoading || !customer) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={customer.name}
        description={`${customer.phone}${customer.email ? ` · ${customer.email}` : ''} · ${customer.payment_terms_days} day terms`}
        backHref="/customers"
        backLabel="Back to customers"
        breadcrumbs={[{ label: 'Customers', href: '/customers' }, { label: customer.name }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={openEdit}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>
            <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 className="mr-1.5 h-3.5 w-3.5" />Delete</Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4">
          <p className="text-xs uppercase font-medium text-muted-foreground">Total Billed</p>
          <p className="text-xl font-bold text-foreground mt-1 tabular-nums">{formatKES(totals.invoiced)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase font-medium text-muted-foreground">Total Paid</p>
          <p className="text-xl font-bold text-success mt-1 tabular-nums">{formatKES(totals.paid)}</p>
        </Card>
        <Card className="p-4 border-destructive/30">
          <p className="text-xs uppercase font-medium text-muted-foreground">Balance Owed</p>
          <div className="mt-1"><MoneyText amount={totals.balance} variant={totals.balance > 0 ? 'negative' : 'muted'} size="lg" /></div>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase font-medium text-muted-foreground">Activity</p>
          <p className="text-sm font-semibold text-foreground mt-1">{invoices.length} invoices · {trips.length} trips</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {customer.phone && <a href={`tel:${customer.phone}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Phone className="h-3 w-3" />Call</a>}
            {customer.email && <button type="button" onClick={() => void handlePaymentFollowUp()} className="inline-flex items-center gap-1 text-primary hover:underline"><Mail className="h-3 w-3" />Email Payment Follow-Up</button>}
          </div>
        </Card>
      </div>

      <Tabs defaultValue="invoices" className="w-full">
        <TabsList className="flex w-full max-w-md overflow-x-auto no-scrollbar h-auto p-1 gap-1 sm:grid sm:grid-cols-3 sm:h-10">
          <TabsTrigger value="invoices" className="shrink-0">Invoices ({invoices.length})</TabsTrigger>
          <TabsTrigger value="trips" className="shrink-0">Trips ({trips.length})</TabsTrigger>
          <TabsTrigger value="history" className="shrink-0">History</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices" className="mt-4">
          <Card>
            <CardHeader className="p-4 sm:p-6 pb-3">
              <CardTitle className="text-base sm:text-lg flex items-center gap-2"><FileText className="h-4 w-4 text-primary" />Invoices</CardTitle>
              <CardDescription>Billing and payment status for this customer.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="sm:hidden divide-y divide-border">
                {invoices.length === 0 ? <div className="p-6 text-center text-xs text-muted-foreground">No invoices yet.</div> : pagedInvoices.map((inv) => (
                  <div key={inv.id} className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/invoices?search=${encodeURIComponent(inv.number)}`} className="font-mono font-bold text-primary text-sm hover:underline">{inv.number}</Link>
                      <StatusBadge status={inv.status} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div><span className="text-[10px] text-muted-foreground block">Amount</span><span className="font-mono">{formatKES(inv.amount)}</span></div>
                      <div><span className="text-[10px] text-muted-foreground block">Paid</span><span className="font-mono text-success">{formatKES(inv.total_paid)}</span></div>
                      <div><span className="text-[10px] text-muted-foreground block">Balance</span><MoneyText amount={inv.balance_due} variant={Number(inv.balance_due) > 0 ? 'negative' : 'muted'} size="sm" /></div>
                    </div>
                    <p className="text-[11px] text-muted-foreground">Due {formatDate(inv.due_date)}{inv.trip?.reference ? ` · ${inv.trip.reference}` : ''}</p>
                  </div>
                ))}
              </div>
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm min-w-[760px]">
                  <thead className="bg-secondary/60 text-muted-foreground text-xs uppercase border-y border-border">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">Invoice</th>
                      <th className="py-3 px-4 text-left font-medium">Trip</th>
                      <th className="py-3 px-4 text-left font-medium">Due Date</th>
                      <th className="py-3 px-4 text-right font-medium">Amount</th>
                      <th className="py-3 px-4 text-right font-medium">Paid</th>
                      <th className="py-3 px-4 text-right font-medium">Balance</th>
                      <th className="py-3 px-4 text-center font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {invoices.length === 0 ? (
                      <tr><td colSpan={7} className="p-6 text-center text-xs text-muted-foreground">No invoices yet.</td></tr>
                    ) : pagedInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-muted/40">
                        <td className="py-3 px-4 font-mono font-semibold text-primary"><Link href={`/invoices?search=${encodeURIComponent(inv.number)}`} className="hover:underline">{inv.number}</Link></td>
                        <td className="py-3 px-4 text-xs text-foreground">{inv.trip?.reference || '—'}</td>
                        <td className="py-3 px-4 text-xs text-muted-foreground">{formatDate(inv.due_date)}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs">{formatKES(inv.amount)}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-success">{formatKES(inv.total_paid)}</td>
                        <td className="py-3 px-4 text-right"><MoneyText amount={inv.balance_due} variant={Number(inv.balance_due) > 0 ? 'negative' : 'muted'} size="sm" /></td>
                        <td className="py-3 px-4 text-center"><StatusBadge status={inv.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {invoices.length > 0 && (
                <div className="flex items-center justify-between gap-2 p-3 border-t border-border text-xs">
                  <span className="text-muted-foreground">Page {safeInvPage} of {invTotalPages} · {invoices.length} invoices</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={safeInvPage <= 1} onClick={() => setInvPage((p) => Math.max(1, p - 1))}>Prev</Button>
                    <Button size="sm" variant="outline" disabled={safeInvPage >= invTotalPages} onClick={() => setInvPage((p) => Math.min(invTotalPages, p + 1))}>Next</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="trips" className="mt-4">
          <Card>
            <CardHeader className="p-4 sm:p-6 pb-3">
              <CardTitle className="text-base sm:text-lg">Trips</CardTitle>
              <CardDescription>Trips billed to this customer.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="sm:hidden divide-y divide-border">
                {trips.length === 0 ? <div className="p-6 text-center text-xs text-muted-foreground">No trips yet.</div> : pagedTrips.map((trip) => (
                  <div key={trip.id} className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/trips/${trip.id}`} className="font-mono font-bold text-primary text-sm hover:underline">{trip.reference}</Link>
                      <StatusBadge status={trip.status} />
                    </div>
                    <p className="text-xs font-semibold text-foreground">{trip.origin} → {trip.destination}</p>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{formatDate(trip.start_date)}{trip.truck?.reg_number ? ` · ${trip.truck.reg_number}` : ''}</span>
                      <MoneyText amount={trip.agreed_rate} size="sm" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm min-w-[700px]">
                  <thead className="bg-secondary/60 text-muted-foreground text-xs uppercase border-y border-border">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">Trip Ref</th>
                      <th className="py-3 px-4 text-left font-medium">Route</th>
                      <th className="py-3 px-4 text-left font-medium">Truck</th>
                      <th className="py-3 px-4 text-left font-medium">Date</th>
                      <th className="py-3 px-4 text-right font-medium">Rate</th>
                      <th className="py-3 px-4 text-center font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trips.length === 0 ? (
                      <tr><td colSpan={6} className="p-6 text-center text-xs text-muted-foreground">No trips yet.</td></tr>
                    ) : pagedTrips.map((trip) => (
                      <tr key={trip.id} className="hover:bg-muted/40">
                        <td className="py-3 px-4 font-mono font-semibold text-primary"><Link href={`/trips/${trip.id}`} className="hover:underline">{trip.reference}</Link></td>
                        <td className="py-3 px-4 text-xs">{trip.origin} → {trip.destination}</td>
                        <td className="py-3 px-4 font-mono text-xs">{trip.truck?.reg_number || '—'}</td>
                        <td className="py-3 px-4 text-xs text-muted-foreground">{formatDate(trip.start_date)}</td>
                        <td className="py-3 px-4 text-right"><MoneyText amount={trip.agreed_rate} size="sm" /></td>
                        <td className="py-3 px-4 text-center"><StatusBadge status={trip.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {trips.length > 0 && (
                <div className="flex items-center justify-between gap-2 p-3 border-t border-border text-xs">
                  <span className="text-muted-foreground">Page {safeTripPage} of {tripTotalPages} · {trips.length} trips</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={safeTripPage <= 1} onClick={() => setTripPage((p) => Math.max(1, p - 1))}>Prev</Button>
                    <Button size="sm" variant="outline" disabled={safeTripPage >= tripTotalPages} onClick={() => setTripPage((p) => Math.min(tripTotalPages, p + 1))}>Next</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <Card className="p-4">
            <CardHeader className="px-0 pt-0 pb-3">
              <CardTitle className="text-base">Customer Audit Trail</CardTitle>
              <CardDescription>Changes to contacts and credit terms.</CardDescription>
            </CardHeader>
            <HistoryTimeline auditableType="customer" auditableId={customer.id} />
          </Card>
        </TabsContent>
      </Tabs>

      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent side="right" className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[92vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Edit Customer</SheetTitle>
            <SheetDescription>Update customer contact and credit terms.</SheetDescription>
          </SheetHeader>
          <form onSubmit={form.handleSubmit((d) => updateMutation.mutate(d))} className="space-y-4 py-4">
            <div>
              <label className="text-xs font-semibold block mb-1">Company / Client Name</label>
              <Input {...form.register('name')} />
              {form.formState.errors.name && <p className="text-[11px] text-destructive mt-1">{form.formState.errors.name.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Phone Number</label>
              <Input {...form.register('phone')} />
              {form.formState.errors.phone && <p className="text-[11px] text-destructive mt-1">{form.formState.errors.phone.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Email Address</label>
              <Input type="email" {...form.register('email')} />
              {form.formState.errors.email && <p className="text-[11px] text-destructive mt-1">{form.formState.errors.email.message}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Payment Credit Terms (Days)</label>
              <Input type="number" {...form.register('payment_terms_days', { valueAsNumber: true })} />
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
            <DialogTitle className="text-destructive">Remove Customer</DialogTitle>
            <DialogDescription>Remove {customer.name}? Customers with trips or invoices cannot be deleted.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDeleteOpen(false)} disabled={deleteMutation.isPending}>Cancel</Button>
            <Button variant="destructive" className="w-full sm:w-auto" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending}>{deleteMutation.isPending ? 'Removing...' : 'Remove Customer'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
