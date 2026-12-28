'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Eye, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/formatters';
import { Inspection, InspectionType, PaginatorResponse, Truck } from '@/types';
import { InspectionReviewBadge, InspectionTypeBadge } from './InspectionBadges';
import { FILTER_SELECT_CLASSES, INSPECTION_TYPE_LABELS, normalizePaginator } from './inspection-utils';

interface InspectionHistorySectionProps {
  truck?: Truck | null;
  canVerify: boolean;
  onViewInspection: (id: number) => void;
  onVerifyInspection: (id: number) => void;
  verifyingId: number | null;
}

export function InspectionHistorySection({
  truck,
  canVerify,
  onViewInspection,
  onVerifyInspection,
  verifyingId,
}: InspectionHistorySectionProps) {
  const [selectedTruckId, setSelectedTruckId] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  useEffect(() => {
    setPage(1);
  }, [selectedTruckId, typeFilter, dateFrom, dateTo, perPage]);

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

  const { data, isLoading, isFetching, isError, refetch } = useQuery<PaginatorResponse<Inspection>>({
    queryKey: [
      'truck-inspections',
      truck?.id ?? 'fleet',
      effectiveTruckId ?? 'all',
      typeFilter,
      dateFrom,
      dateTo,
      page,
      perPage,
    ],
    queryFn: () =>
      api.get<PaginatorResponse<Inspection>>('/inspections', {
        truck_id: effectiveTruckId,
        type: typeFilter === 'all' ? undefined : typeFilter,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        per_page: perPage,
      }),
  });

  const { items, meta } = normalizePaginator(data);
  const currentPage = meta?.current_page ?? 1;
  const lastPage = meta?.last_page ?? 1;
  const colSpan = truck ? 7 : 8;

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        {!truck && (
          <select
            value={selectedTruckId}
            onChange={(e) => setSelectedTruckId(e.target.value)}
            className={`${FILTER_SELECT_CLASSES} lg:w-44`}
            aria-label="Filter by truck"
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
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className={`${FILTER_SELECT_CLASSES} lg:w-48`}
          aria-label="Filter by inspection type"
        >
          <option value="all">All inspection types</option>
          {(Object.keys(INSPECTION_TYPE_LABELS) as InspectionType[]).map((key) => (
            <option key={key} value={key}>
              {INSPECTION_TYPE_LABELS[key]}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2 flex-1 flex-wrap sm:flex-nowrap">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 text-xs flex-1 min-w-[135px]"
            aria-label="Submitted from date"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 text-xs flex-1 min-w-[135px]"
            aria-label="Submitted to date"
          />
        </div>
        <div className="flex items-center gap-2 justify-end">
          {(typeFilter !== 'all' || dateFrom || dateTo || (!truck && selectedTruckId !== 'all')) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setTypeFilter('all');
                setDateFrom('');
                setDateTo('');
                setSelectedTruckId('all');
              }}
            >
              Clear filters
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
          Failed to load inspection history.{' '}
          <button type="button" onClick={() => refetch()} className="underline font-semibold ml-1">
            Retry
          </button>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Type</TableHead>
              {!truck && <TableHead>Truck</TableHead>}
              <TableHead>Trailer</TableHead>
              <TableHead>Open Defects</TableHead>
              <TableHead>Review Status</TableHead>
              <TableHead>Submitted By</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell colSpan={colSpan}>
                    <div className="h-6 w-full rounded bg-muted animate-pulse" />
                  </TableCell>
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10 text-sm text-muted-foreground">
                  {truck
                    ? 'No inspections recorded for this truck match the current filters.'
                    : 'No inspections match the current filters.'}
                </TableCell>
              </TableRow>
            ) : (
              items.map((inspection) => {
                const needsVerify = inspection.status === 'submitted' && !inspection.verified_at;
                return (
                  <TableRow key={inspection.id}>
                    <TableCell className="whitespace-nowrap text-xs font-medium">
                      {formatDateTime(inspection.submitted_at)}
                    </TableCell>
                    <TableCell>
                      <InspectionTypeBadge type={inspection.type} />
                    </TableCell>
                    {!truck && (
                      <TableCell className="text-xs font-mono font-semibold whitespace-nowrap">
                        {inspection.truck?.reg_number ?? `#${inspection.truck_id}`}
                      </TableCell>
                    )}
                    <TableCell className="text-xs">
                      {inspection.trailer?.reg_number ? (
                        <span className="font-mono font-semibold">{inspection.trailer.reg_number}</span>
                      ) : (
                        <span className="text-muted-foreground">Head only</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {(inspection.open_defects_count ?? 0) > 0 ? (
                        <Badge variant="destructive">{inspection.open_defects_count} open</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <InspectionReviewBadge status={inspection.status} verifiedAt={inspection.verified_at} />
                        {inspection.verifiedBy?.name && (
                          <p className="text-[11px] text-muted-foreground">by {inspection.verifiedBy.name}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{inspection.submittedBy?.name ?? '-'}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onViewInspection(inspection.id)}
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          View
                        </Button>
                        {canVerify && needsVerify && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => onVerifyInspection(inspection.id)}
                            disabled={verifyingId === inspection.id}
                          >
                            {verifyingId === inspection.id ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                            ) : (
                              <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                            )}
                            Verify
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}

      {meta && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>
              Showing {meta.from ?? 0}–{meta.to ?? 0} of {meta.total} inspections
            </span>
            <select
              value={perPage}
              onChange={(e) => setPerPage(Number(e.target.value))}
              className="h-8 px-2 rounded-lg border border-input bg-card text-xs"
              aria-label="Inspections per page"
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
              disabled={currentPage <= 1 || isFetching}
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              Prev
            </Button>
            <span className="px-1 font-medium text-foreground">
              Page {currentPage} of {Math.max(1, lastPage)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={currentPage >= lastPage || isFetching}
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
