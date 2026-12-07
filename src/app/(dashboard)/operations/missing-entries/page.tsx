'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Download,
  ExternalLink,
  ShieldAlert,
  Container,
  FileText,
  Search,
  Info,
  Wrench,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatCard } from '@/components/shared/StatCard';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/lib/api';
import { toast } from 'sonner';

type Severity = 'critical' | 'warning' | 'info';

interface MissingIssue {
  id: string | number;
  rule: string;
  category: string;
  severity: Severity;
  title: string;
  description: string;
  trip_id?: number | null;
  trip_reference?: string | null;
  truck_reg?: string | null;
  truck_id?: number | null;
  driver_id?: number | null;
  driver_name?: string | null;
  document_number?: string | null;
  container_number?: string | null;
}

interface MissingEntriesApiResponse {
  status?: string;
  data: MissingIssue[];
  meta?: {
    total?: number;
    by_category?: Record<string, number>;
    by_severity?: Record<string, number>;
  };
}

const RULE_HELP: Record<string, { label: string; howToFix: string; plain: string }> = {
  delivery_note_missing: {
    label: 'Delivery note missing',
    plain: 'Trip was delivered but there is no delivery note.',
    howToFix: 'Open the trip, go to Documents, and add the Delivery Note (after delivery).',
  },
  delivery_note_unsigned_or_no_file: {
    label: 'Delivery note not signed / no scan',
    plain: 'Delivery note exists but is not signed or has no scan/photo.',
    howToFix: 'Open the trip document, mark it signed and upload the scanned DN.',
  },
  interchange_missing: {
    label: 'Gate-out EIR missing',
    plain: 'A container trip is missing the gate-out interchange receipt.',
    howToFix: 'Open the trip and add the Gate-Out Equipment Interchange Receipt (EIR).',
  },
  document_no_file: {
    label: 'Document has no scanned copy',
    plain: 'The document was recorded but no file was uploaded.',
    howToFix: 'Open the trip and upload the scan/photo for this document.',
  },
  document_duplicate_number_attempt: {
    label: 'Document number override used',
    plain: 'This document was saved using an override reason.',
    howToFix: 'Review the document number for mistakes and confirm the reason is valid.',
  },
  interchange_no_return: {
    label: 'Container not returned (no Gate-In)',
    plain: 'Container left the port but no return (Gate-In) has been recorded.',
    howToFix: 'Record the Gate-In/return EIR for this container on the return trip.',
  },
  container_free_days_ending: {
    label: 'Container free days ending/expired',
    plain: 'Container free days are ending or already expired (detention risk).',
    howToFix: 'Return the container urgently and record the Gate-In EIR.',
  },
};

function severityStyles(severity: Severity) {
  if (severity === 'critical') return 'bg-destructive/10 text-destructive border-destructive/20';
  if (severity === 'warning') return 'bg-amber-500/10 text-amber-700 border-amber-500/20';
  return 'bg-muted text-muted-foreground border-border';
}
function severityLabel(severity: Severity) {
  if (severity === 'critical') return 'Urgent';
  if (severity === 'warning') return 'Needs attention';
  return 'Info';
}

export default function MissingEntriesPage() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const tripIdParam = searchParams.get('trip_id') || '';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [rule, setRule] = useState(searchParams.get('rule_key') || searchParams.get('rule') || 'all');
  const [truck, setTruck] = useState('all');
  const [driver, setDriver] = useState('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const { data, isLoading, isFetching } = useQuery<MissingEntriesApiResponse>({
    queryKey: ['missing-entries'],
    queryFn: () => api.get<MissingEntriesApiResponse>('/missing-entries'),
  });

  const scanMutation = useMutation({
    mutationFn: () => api.post('/missing-entries/scan', {}),
    onSuccess: async (res: any) => {
      await queryClient.invalidateQueries({ queryKey: ['missing-entries'] });
      const total = res?.result?.total_found ?? res?.meta?.total;
      toast.success(typeof total === 'number' ? `Recheck complete. ${total} issue(s) found.` : 'Recheck complete.');
    },
    onError: () => toast.error('Could not run recheck. Please try again.'),
  });

  const issues = data?.data ?? [];

  const categories = useMemo(() => Array.from(new Set(issues.map((i) => i.category).filter(Boolean))).sort(), [issues]);
  const rules = useMemo(() => Array.from(new Set(issues.map((i) => i.rule).filter(Boolean))).sort(), [issues]);
  const trucks = useMemo(() => Array.from(new Set(issues.map((i) => i.truck_reg).filter(Boolean) as string[])).sort(), [issues]);
  const drivers = useMemo(() => Array.from(new Set(issues.map((i) => i.driver_name).filter(Boolean) as string[])).sort(), [issues]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((i) => {
      if (tripIdParam && String(i.trip_id) !== String(tripIdParam)) return false;
      if (category !== 'all' && i.category !== category) return false;
      if (severity !== 'all' && i.severity !== severity) return false;
      if (rule !== 'all' && i.rule !== rule) return false;
      if (truck !== 'all' && i.truck_reg !== truck) return false;
      if (driver !== 'all' && i.driver_name !== driver) return false;
      if (!q) return true;
      const hay = [i.title, i.description, i.rule, i.trip_reference, i.truck_reg, i.driver_name, i.document_number, i.container_number]
        .filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [issues, category, severity, rule, truck, driver, search, tripIdParam]);

  useEffect(() => { setPage(1); }, [search, category, severity, rule, truck, driver, perPage]);

  const total = data?.meta?.total ?? issues.length;
  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const detentionCount = issues.filter((i) => i.category === 'Detention risk').length;
  const docsCount = issues.filter((i) => i.category === 'Documents').length;
  const affectedTrips = new Set(issues.map((i) => i.trip_id).filter(Boolean)).size;

  const lastPage = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, lastPage);
  const paged = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  const clearFilters = () => { setSearch(''); setCategory('all'); setSeverity('all'); setRule('all'); setTruck('all'); setDriver('all'); setPage(1); if (tripIdParam) window.history.replaceState(null, '', '/operations/missing-entries'); };
  const hasFilters = !!search || category !== 'all' || severity !== 'all' || rule !== 'all' || truck !== 'all' || driver !== 'all' || !!tripIdParam;

  const exportCsv = () => {
    const rows = filtered.map((i) => ({
      Urgency: severityLabel(i.severity),
      Category: i.category || '',
      Issue: RULE_HELP[i.rule]?.label || i.title || i.rule,
      WhatIsWrong: i.description || '',
      Trip: i.trip_reference || '',
      Truck: i.truck_reg || '',
      Driver: i.driver_name || '',
      Document: i.document_number || '',
      Container: i.container_number || '',
      HowToFix: RULE_HELP[i.rule]?.howToFix || '',
    }));
    const header = Object.keys(rows[0] || { Urgency: '', Category: '', Issue: '', WhatIsWrong: '', Trip: '', Truck: '', Driver: '', Document: '', Container: '', HowToFix: '' });
    const esc = (v: unknown) => { const val = String(v ?? ''); return /[",\n]/.test(val) ? '"' + val.replace(/"/g, '""') + '"' : val; };
    const csv = [header.join(','), ...rows.map((r) => header.map((h) => esc((r as any)[h])).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'missing-entries.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Missing Entries"
        description="Find trip and document problems that need fixing, so your records, billing, and container returns stay complete."
        backHref="/"
        backLabel="Back to dashboard"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending || isFetching} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${scanMutation.isPending ? 'animate-spin' : ''}`} />
              <span>{scanMutation.isPending ? 'Checking...' : 'Recheck now'}</span>
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              <span>Export list</span>
            </Button>
          </div>
        }
      />

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-4 flex gap-3">
          <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-foreground">How this page helps you</p>
            <p className="text-muted-foreground mt-1">It automatically checks your trips and container documents and tells you what is missing. Fixing these prevents billing delays, missing proof of delivery, and container detention charges.</p>
            <div className="mt-2 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">Simple steps:</span> 1) pick an issue → 2) click <span className="font-medium text-foreground">Open trip &amp; fix</span> → 3) add the missing document/detail → 4) click <span className="font-medium text-foreground">Recheck now</span>.
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard title="Issues to fix" value={isLoading ? '...' : total} subtitle={total === 0 ? 'All clear' : `Across ${affectedTrips} trip(s)`} valueClassName={total > 0 ? 'text-destructive font-bold' : 'text-success font-bold'} icon={<AlertTriangle className="h-5 w-5 text-destructive" />} />
        <StatCard title="Urgent" value={isLoading ? '...' : criticalCount} subtitle="Needs action now" valueClassName={criticalCount > 0 ? 'text-destructive font-bold' : 'text-foreground'} icon={<ShieldAlert className="h-5 w-5 text-destructive" />} />
        <StatCard title="Detention risk" value={isLoading ? '...' : detentionCount} subtitle="Containers to return" valueClassName={detentionCount > 0 ? 'text-amber-600 font-bold' : 'text-foreground'} icon={<Container className="h-5 w-5 text-amber-600" />} />
        <StatCard title="Document issues" value={isLoading ? '...' : docsCount} subtitle="Missing notes/scans" icon={<FileText className="h-5 w-5 text-primary" />} />
      </div>

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
            </div>
            {hasFilters && <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={clearFilters}>Clear filters</Button>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search trip, plate, driver, container..." className="pl-9 h-9 text-xs" />
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs text-foreground">
              <option value="all">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs text-foreground">
              <option value="all">All urgency levels</option>
              <option value="critical">Urgent</option>
              <option value="warning">Needs attention</option>
              <option value="info">Info</option>
            </select>
            <select value={rule} onChange={(e) => setRule(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs text-foreground">
              <option value="all">All issue types</option>
              {rules.map((r) => <option key={r} value={r}>{RULE_HELP[r]?.label || r}</option>)}
            </select>
            <select value={truck} onChange={(e) => setTruck(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs text-foreground">
              <option value="all">All trucks</option>
              {trucks.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={driver} onChange={(e) => setDriver(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs text-foreground">
              <option value="all">All drivers</option>
              {drivers.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">What needs fixing</CardTitle>
          <CardDescription className="text-xs">Showing {filtered.length === 0 ? 0 : (safePage - 1) * perPage + 1}-{Math.min(safePage * perPage, filtered.length)} of {filtered.length} issue(s){filtered.length !== total ? ` (filtered from ${total})` : ''}{tripIdParam ? ` for trip #${tripIdParam}` : ''}. Open a trip to fix the problem.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground px-4">
              <CheckCircle2 className="h-10 w-10 text-success mx-auto mb-2 opacity-80" />
              <p className="font-semibold text-foreground">{total === 0 ? 'No missing entries found' : 'No issues match your filters'}</p>
              <p className="text-xs mt-1">{total === 0 ? 'Your trip records and documents look complete right now.' : 'Try clearing the search or filters.'}</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {paged.map((issue) => {
                const help = RULE_HELP[issue.rule];
                const fixHref = issue.trip_id ? `/trips/${issue.trip_id}?tab=documents` : '/trips';
                return (
                  <div key={issue.id} className="p-4 hover:bg-muted/30 transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${severityStyles(issue.severity)}`}>{severityLabel(issue.severity)}</span>
                          <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{issue.category || 'General'}</span>
                          <p className="text-sm font-semibold text-foreground">{help?.label || issue.title || issue.rule}</p>
                        </div>
                        <p className="text-xs text-muted-foreground">{help?.plain || issue.description}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                          <span>Trip: <span className="font-mono font-semibold text-foreground">{issue.trip_reference || '—'}</span></span>
                          <span>Truck: <span className="font-mono font-semibold text-foreground">{issue.truck_reg || '—'}</span></span>
                          <span>Driver: <span className="font-medium text-foreground">{issue.driver_name || '—'}</span></span>
                          {issue.document_number && <span>Document: <span className="font-mono text-foreground">{issue.document_number}</span></span>}
                          {issue.container_number && <span>Container: <span className="font-mono text-foreground">{issue.container_number}</span></span>}
                        </div>
                        <div className="flex items-start gap-2 text-[11px] text-foreground bg-secondary/60 rounded-md px-2.5 py-2">
                          <Wrench className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span><span className="font-semibold">How to fix:</span> {help?.howToFix || 'Open the related trip and complete the missing information.'}</span>
                        </div>
                      </div>
                      <div className="shrink-0">
                        <Button asChild size="sm" className="h-8 text-xs gap-1.5">
                          <Link href={fixHref}><span>Open trip &amp; fix</span><ExternalLink className="h-3.5 w-3.5" /></Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filtered.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-t border-border">
              <p className="text-xs text-muted-foreground">
                Showing <span className="font-semibold text-foreground">{(safePage - 1) * perPage + 1}</span>–<span className="font-semibold text-foreground">{Math.min(safePage * perPage, filtered.length)}</span> of <span className="font-semibold text-foreground">{filtered.length}</span> issues
              </p>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">Rows</label>
                <select value={perPage} onChange={(e) => setPerPage(Number(e.target.value))} className="h-8 px-2 rounded-lg border border-input bg-card text-xs text-foreground">
                  {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <Button variant="outline" size="sm" className="h-8 px-2" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <span className="text-xs text-muted-foreground whitespace-nowrap">Page <span className="font-semibold text-foreground">{safePage}</span> of <span className="font-semibold text-foreground">{lastPage}</span></span>
                <Button variant="outline" size="sm" className="h-8 px-2" disabled={safePage >= lastPage} onClick={() => setPage((p) => Math.min(lastPage, p + 1))}><ChevronRight className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
