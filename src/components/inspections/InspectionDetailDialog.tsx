'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Camera, CheckCircle2, Loader2, MapPin, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { api, openProtectedFile } from '@/lib/api';
import { formatDateTime, formatKES, formatKm } from '@/lib/formatters';
import { Inspection, InspectionAppliesTo, InspectionResult } from '@/types';
import {
  AppliesToBadge,
  DefectStatusBadge,
  InspectionReviewBadge,
  InspectionTypeBadge,
  ResultValueBadge,
  SeverityBadge,
} from './InspectionBadges';
import { APPLIES_TO_LABELS, INSPECTION_TYPE_LABELS, getApiErrorMessage } from './inspection-utils';

interface InspectionDetailDialogProps {
  inspectionId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canVerify: boolean;
  onVerify: (inspectionId: number) => void;
  isVerifying: boolean;
}

export function InspectionDetailDialog({
  inspectionId,
  open,
  onOpenChange,
  canVerify,
  onVerify,
  isVerifying,
}: InspectionDetailDialogProps) {
  const [openingPhotoId, setOpeningPhotoId] = useState<number | null>(null);

  const { data, isLoading, isError, error } = useQuery<{ data: Inspection }>({
    queryKey: ['inspection-detail', inspectionId],
    queryFn: () => api.get<{ data: Inspection }>(`/inspections/${inspectionId}`),
    enabled: open && inspectionId !== null,
  });

  const inspection = data?.data;
  const results = inspection?.results ?? [];
  const defects = inspection?.defects ?? [];
  const passCount = results.filter((r) => r.result === 'pass').length;
  const failCount = results.filter((r) => r.result === 'fail').length;
  const naCount = results.filter((r) => r.result === 'na').length;

  const groups: InspectionAppliesTo[] = ['head', 'coupling', 'trailer'];

  const handleOpenPhoto = async (result: InspectionResult) => {
    setOpeningPhotoId(result.id);
    try {
      await openProtectedFile(`/inspection-results/${result.id}/photo`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to open photo'));
    } finally {
      setOpeningPhotoId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            {inspection ? (
              <>
                <InspectionTypeBadge type={inspection.type} />
                <span>Inspection #{inspection.id}</span>
                <InspectionReviewBadge status={inspection.status} verifiedAt={inspection.verified_at} />
              </>
            ) : (
              'Inspection Details'
            )}
          </DialogTitle>
          <DialogDescription>
            Immutable inspection record with checklist snapshots and reported defects.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : isError || !inspection ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {getApiErrorMessage(error, 'Failed to load inspection details.')}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-border bg-secondary/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground">Truck Head:</span>{' '}
                <span className="font-semibold text-foreground">{inspection.truck?.reg_number ?? `#${inspection.truck_id}`}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Trailer:</span>{' '}
                <span className="font-semibold text-foreground">
                  {inspection.trailer?.reg_number ?? (inspection.trailer_id ? `#${inspection.trailer_id}` : 'None (Head only)')}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Submitted:</span>{' '}
                <span className="font-medium text-foreground">{formatDateTime(inspection.submitted_at)}</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">By:</span>{' '}
                <span className="font-medium text-foreground">{inspection.submittedBy?.name ?? 'Unknown'}</span>
              </div>
              {inspection.odometer_km !== null && inspection.odometer_km !== undefined && (
                <div>
                  <span className="text-muted-foreground">Odometer:</span>{' '}
                  <span className="font-medium text-foreground">{formatKm(inspection.odometer_km)}</span>
                </div>
              )}
              {inspection.location && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-foreground">{inspection.location}</span>
                </div>
              )}
              {inspection.verified_at && (
                <div className="sm:col-span-2 flex flex-wrap items-center gap-1.5 text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Verified by {inspection.verifiedBy?.name ?? 'Owner/Manager'} on {formatDateTime(inspection.verified_at)}
                  </span>
                </div>
              )}
            </div>

            {inspection.notes && (
              <div className="rounded-lg border border-border p-3 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  General Notes
                </div>
                <p className="whitespace-pre-wrap text-foreground">{inspection.notes}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="secondary">{results.length} items checked</Badge>
              <Badge variant="success">{passCount} Pass</Badge>
              <Badge variant={failCount > 0 ? 'destructive' : 'secondary'}>{failCount} Fail</Badge>
              <Badge variant="slate">{naCount} N/A</Badge>
              {inspection.type === 'post_trip' && !inspection.verified_at && (
                <span className="text-muted-foreground">
                  {INSPECTION_TYPE_LABELS.post_trip}: verifying helps release the truck maintenance hold.
                </span>
              )}
            </div>

            {canVerify && inspection.status === 'submitted' && !inspection.verified_at && (
              <div className="rounded-xl border border-warning/40 bg-warning-bg/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-foreground">
                  {inspection.type === 'post_trip'
                    ? 'Verifying records your review. The truck returns to Available only when all critical defects are verified and it has no planned or in-transit trips.'
                    : 'Record that you have reviewed and verified this inspection.'}
                </p>
                <Button
                  size="sm"
                  onClick={() => onVerify(inspection.id)}
                  disabled={isVerifying}
                  className="shrink-0"
                >
                  {isVerifying && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                  Verify Inspection
                </Button>
              </div>
            )}

            {groups.map((group) => {
              const groupResults = results.filter((r) => (r.applies_to || 'head') === group);
              if (groupResults.length === 0) return null;
              return (
                <div key={group} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {APPLIES_TO_LABELS[group]} Checklist ({groupResults.length})
                  </h4>
                  <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
                    {groupResults.map((result) => (
                      <div key={result.id} className="p-3 space-y-2 bg-card">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <p className="text-sm font-medium text-foreground">
                              {result.label_snapshot || result.checklist_item?.label || `Item #${result.checklist_item_id}`}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SeverityBadge severity={result.severity_snapshot} />
                              {result.photo_required_snapshot && (
                                <Badge variant="outline">Photo required</Badge>
                              )}
                            </div>
                          </div>
                          <ResultValueBadge value={result.result} />
                        </div>
                        {result.note && (
                          <p
                            className={`text-xs rounded-md p-2 whitespace-pre-wrap ${
                              result.result === 'fail'
                                ? 'bg-destructive/10 text-destructive'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {result.note}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {(result.photo_cloudinary_public_id || result.photo_path) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenPhoto(result)}
                              disabled={openingPhotoId === result.id}
                            >
                              {openingPhotoId === result.id ? (
                                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              ) : (
                                <Camera className="h-3.5 w-3.5 mr-1.5" />
                              )}
                              View Photo
                            </Button>
                          )}
                          {result.defect && (
                            <div className="flex items-center gap-1.5 text-xs">
                              <DefectStatusBadge status={result.defect.status} />
                              {result.defect.repair_cost !== undefined &&
                                result.defect.repair_cost !== null && (
                                  <span className="text-muted-foreground">
                                    Cost: {formatKES(result.defect.repair_cost)}
                                  </span>
                                )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {defects.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Defects Recorded ({defects.length})
                </h4>
                <div className="space-y-2">
                  {defects.map((defect) => (
                    <div key={defect.id} className="rounded-lg border border-border p-3 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <DefectStatusBadge status={defect.status} />
                        <SeverityBadge severity={defect.severity} />
                        <AppliesToBadge appliesTo={defect.applies_to} />
                        {defect.repair_cost !== undefined && defect.repair_cost !== null && (
                          <span className="ml-auto font-medium text-foreground">
                            Repair cost: {formatKES(defect.repair_cost)}
                          </span>
                        )}
                      </div>
                      <p className="text-foreground">{defect.description}</p>
                      {defect.fix_note && (
                        <p className="text-muted-foreground">
                          <span className="font-medium">Fix note:</span> {defect.fix_note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
