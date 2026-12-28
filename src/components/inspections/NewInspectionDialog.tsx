'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Camera, CheckCircle2, Loader2, RotateCcw, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  Inspection,
  InspectionChecklistItem,
  InspectionResultValue,
  InspectionType,
  PaginatorResponse,
  Trailer,
  Truck,
} from '@/types';
import { AppliesToBadge, SeverityBadge } from './InspectionBadges';
import {
  SELECT_CLASSES,
  TEXTAREA_CLASSES,
  createIdempotencyKey,
  getApiErrorMessage,
  getApplicableItems,
} from './inspection-utils';

interface NewInspectionDialogProps {
  truck: Truck;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: (inspection: Inspection, message: string) => void;
}

interface ItemAnswer {
  result?: InspectionResultValue;
  note: string;
  photo: File | null;
}

const INSPECTION_TYPE_OPTIONS: { value: InspectionType; label: string; hint: string }[] = [
  { value: 'pre_trip', label: 'Pre-Trip', hint: 'Before departure' },
  { value: 'post_trip', label: 'Post-Trip', hint: 'After arrival · maintenance hold' },
  { value: 'coupling_change', label: 'Coupling Change', hint: 'Trailer swap · coupling & trailer' },
  { value: 'workshop', label: 'Workshop', hint: 'General workshop check' },
];

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function NewInspectionDialog({ truck, open, onOpenChange, onSubmitted }: NewInspectionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <NewInspectionDialogBody
          truck={truck}
          onOpenChange={onOpenChange}
          onSubmitted={onSubmitted}
        />
      )}
    </Dialog>
  );
}

function NewInspectionDialogBody({
  truck,
  onOpenChange,
  onSubmitted,
}: {
  truck: Truck;
  onOpenChange: (open: boolean) => void;
  onSubmitted: (inspection: Inspection, message: string) => void;
}) {
  const [type, setType] = useState<InspectionType>('pre_trip');
  const [trailerId, setTrailerId] = useState<string>(
    truck.current_assignment?.trailer_id ? String(truck.current_assignment.trailer_id) : ''
  );
  const [odometerKm, setOdometerKm] = useState<string>(
    truck.odometer_km !== null && truck.odometer_km !== undefined ? String(truck.odometer_km) : ''
  );
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [answers, setAnswers] = useState<Record<number, ItemAnswer>>({});
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createIdempotencyKey());
  const [clientErrors, setClientErrors] = useState<string[]>([]);
  const [invalidItemIds, setInvalidItemIds] = useState<number[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const { data: checklistData, isLoading: checklistLoading, isError: checklistError } = useQuery<{
    data: InspectionChecklistItem[];
  }>({
    queryKey: ['inspections-checklist', truck.organization_id],
    queryFn: () => api.get<{ data: InspectionChecklistItem[] }>('/inspections/checklist'),
    staleTime: 60_000,
  });

  const { data: trailersData, isLoading: trailersLoading } = useQuery<PaginatorResponse<Trailer>>({
    queryKey: ['trailers-for-inspection', truck.organization_id],
    queryFn: () => api.get<PaginatorResponse<Trailer>>('/trailers', { per_page: 100, status: 'all' }),
    staleTime: 60_000,
  });

  const trailers = useMemo(() => {
    const list = [...(trailersData?.data ?? [])];
    const current = truck.current_assignment?.trailer;
    if (current && !list.some((t) => t.id === current.id)) {
      list.push(current);
    }
    return list;
  }, [trailersData, truck.current_assignment]);

  const trailerIdNumber = trailerId ? Number(trailerId) : null;

  const applicableItems = useMemo(
    () => getApplicableItems(checklistData?.data ?? [], type, trailerIdNumber),
    [checklistData, type, trailerIdNumber]
  );

  const answeredCount = applicableItems.filter((item) => answers[item.id]?.result).length;
  const failCount = applicableItems.filter((item) => answers[item.id]?.result === 'fail').length;
  const progressPct = applicableItems.length > 0 ? Math.round((answeredCount / applicableItems.length) * 100) : 0;

  const updateAnswer = (itemId: number, patch: Partial<ItemAnswer>) => {
    setAnswers((prev) => ({
      ...prev,
      [itemId]: {
        result: prev[itemId]?.result,
        note: prev[itemId]?.note ?? '',
        photo: prev[itemId]?.photo ?? null,
        ...patch,
      },
    }));
    setInvalidItemIds((prev) => prev.filter((id) => id !== itemId));
    setServerError(null);
  };

  const handleScopeChange = (nextType: InspectionType, nextTrailerId: string) => {
    const nextTrailerNum = nextTrailerId ? Number(nextTrailerId) : null;
    const validIds = new Set(
      getApplicableItems(checklistData?.data ?? [], nextType, nextTrailerNum).map((item) => item.id)
    );
    setAnswers((prev) => {
      const next: Record<number, ItemAnswer> = {};
      Object.entries(prev).forEach(([key, value]) => {
        const numKey = Number(key);
        if (validIds.has(numKey)) next[numKey] = value;
      });
      return next;
    });
    setType(nextType);
    setTrailerId(nextTrailerId);
    setClientErrors([]);
    setInvalidItemIds([]);
    setServerError(null);
  };

  const handlePhotoSelect = (item: InspectionChecklistItem, file: File | null) => {
    if (!file) return;
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      toast.error(`Photo for "${item.label}" must be JPG, PNG, or WebP.`);
      if (fileInputRefs.current[item.id]) fileInputRefs.current[item.id]!.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error(`Photo for "${item.label}" exceeds the 10 MB limit.`);
      if (fileInputRefs.current[item.id]) fileInputRefs.current[item.id]!.value = '';
      return;
    }
    updateAnswer(item.id, { photo: file });
  };

  const submitMutation = useMutation({
    mutationFn: (formData: FormData) =>
      api.upload<{ message: string; data: Inspection }>('/inspections', formData),
    onSuccess: (res) => {
      onSubmitted(res.data, res.message);
      onOpenChange(false);
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, 'Failed to submit inspection. Please review and try again.');
      setServerError(msg);
      toast.error(msg);
    },
  });

  const handleSubmit = () => {
    setServerError(null);
    const errors: string[] = [];
    const invalidIds = new Set<number>();

    if (type === 'coupling_change' && !trailerIdNumber) {
      errors.push('A trailer is required for a coupling change inspection.');
    }

    const missingAnswers: string[] = [];
    const missingNotes: string[] = [];
    const missingPhotos: string[] = [];

    applicableItems.forEach((item) => {
      const answer = answers[item.id];
      if (!answer?.result) {
        missingAnswers.push(item.label);
        invalidIds.add(item.id);
        return;
      }
      if (answer.result === 'fail') {
        if (!answer.note.trim()) {
          missingNotes.push(item.label);
          invalidIds.add(item.id);
        }
        if (!answer.photo) {
          missingPhotos.push(`${item.label} (fail)`);
          invalidIds.add(item.id);
        }
      } else if (item.photo_required && !answer.photo) {
        missingPhotos.push(item.label);
        invalidIds.add(item.id);
      }
    });

    if (applicableItems.length === 0) {
      errors.push('No active checklist items are available for this inspection type and trailer selection.');
    }
    if (missingAnswers.length > 0) {
      errors.push(`Unanswered items (${missingAnswers.length}): ${missingAnswers.slice(0, 4).join(', ')}${missingAnswers.length > 4 ? '...' : ''}`);
    }
    if (missingNotes.length > 0) {
      errors.push(`Failed items need a note: ${missingNotes.join(', ')}`);
    }
    if (missingPhotos.length > 0) {
      errors.push(`Required photos missing: ${missingPhotos.slice(0, 5).join(', ')}${missingPhotos.length > 5 ? '...' : ''}`);
    }
    if (odometerKm.trim() !== '' && (!/^\d+$/.test(odometerKm.trim()) || Number(odometerKm) < 0)) {
      errors.push('Odometer must be a non-negative whole number.');
      setClientErrors(errors);
      return;
    }

    setClientErrors(errors);
    setInvalidItemIds(Array.from(invalidIds));

    if (errors.length > 0) {
      const firstInvalid = Array.from(invalidIds)[0];
      if (firstInvalid) {
        document.getElementById(`checklist-item-${firstInvalid}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
      return;
    }

    const formData = new FormData();
    formData.append('type', type);
    formData.append('truck_id', String(truck.id));
    if (trailerIdNumber) formData.append('trailer_id', String(trailerIdNumber));
    if (odometerKm.trim() !== '') formData.append('odometer_km', odometerKm.trim());
    if (location.trim()) formData.append('location', location.trim());
    if (notes.trim()) formData.append('notes', notes.trim());
    formData.append('idempotency_key', idempotencyKey);

    applicableItems.forEach((item, index) => {
      const answer = answers[item.id];
      formData.append(`results[${index}][checklist_item_id]`, String(item.id));
      formData.append(`results[${index}][result]`, answer.result as InspectionResultValue);
      if (answer.note.trim()) formData.append(`results[${index}][note]`, answer.note.trim());
      if (answer.photo) formData.append(`results[${index}][photo]`, answer.photo);
    });

    submitMutation.mutate(formData);
  };

  const groups: { key: 'head' | 'coupling' | 'trailer'; title: string; description: string }[] = [
    { key: 'head', title: 'Truck Head', description: 'Cab, engine, brakes, lights and roadworthiness of the truck.' },
    { key: 'coupling', title: 'Coupling & Connections', description: 'Fifth wheel, kingpin, landing gear and air/electrical lines.' },
    { key: 'trailer', title: 'Trailer', description: 'Trailer body, tyres, lights, reflectors and load security.' },
  ];

  const canSubmit = !submitMutation.isPending && !checklistLoading && applicableItems.length > 0;

  return (
    <DialogContent className="max-w-4xl sm:max-w-4xl p-0 gap-0 overflow-hidden flex flex-col max-h-[92vh]">
      <DialogHeader className="p-4 sm:p-6 pb-4 border-b border-border shrink-0">
        <DialogTitle>New Inspection · {truck.reg_number}</DialogTitle>
        <DialogDescription>
          Supervisor checklist submission. All items applicable to the selected unit(s) must be answered.
        </DialogDescription>
      </DialogHeader>

      <div className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-6">
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Inspection Type</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {INSPECTION_TYPE_OPTIONS.map((option) => {
              const active = type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleScopeChange(option.value, trailerId)}
                  className={cn(
                    'text-left rounded-xl border p-3 transition-all',
                    active
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border bg-card hover:bg-muted/50'
                  )}
                >
                  <div className="text-sm font-semibold text-foreground">{option.label}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{option.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        {type === 'post_trip' && (
          <div className="rounded-xl border border-warning/40 bg-warning-bg/40 p-3 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div className="text-xs text-foreground space-y-1">
              <p className="font-semibold">Post-trip inspection places this truck on Maintenance hold.</p>
              <p className="text-muted-foreground">
                On submit, {truck.reg_number} is set to Maintenance and blocked from dispatch. Once you submit, the truck is
                released back to Available only after an owner/manager verifies this inspection, all critical defects are
                verified (not just fixed), and the truck has no planned or in-transit trips. Inactive trucks stay inactive.
              </p>
            </div>
          </div>
        )}

        {type === 'coupling_change' && (
          <div className="rounded-xl border border-info/30 bg-info-bg/40 p-3 text-xs text-foreground">
            Coupling change inspections cover <strong>coupling and trailer items only</strong> ({getApplicableItems(checklistData?.data ?? [], 'coupling_change', 1).length} active items).
            Truck-head items are excluded. Selecting a trailer is mandatory.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Trailer {type === 'coupling_change' ? <span className="text-destructive">*</span> : <span className="text-muted-foreground font-normal">(optional)</span>}
            </label>
            <select
              value={trailerId}
              onChange={(e) => handleScopeChange(type, e.target.value)}
              className={SELECT_CLASSES}
              disabled={trailersLoading}
            >
              <option value="">{type === 'coupling_change' ? 'Select trailer...' : 'No trailer (head only)'}</option>
              {trailers.map((trailer) => (
                <option key={trailer.id} value={String(trailer.id)}>
                  {trailer.reg_number} ({trailer.status})
                </option>
              ))}
            </select>
            {!trailerId && type !== 'coupling_change' && (
              <p className="text-[11px] text-muted-foreground">Select a trailer to include coupling and trailer checks.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Odometer (km)</label>
            <Input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={odometerKm}
              onChange={(e) => setOdometerKm(e.target.value)}
              placeholder="e.g. 125000"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Location</label>
            <Input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Nairobi Yard / Port of Mombasa"
              maxLength={255}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">General Notes (optional)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={TEXTAREA_CLASSES}
            placeholder="Overall condition, trip context, or remarks for reviewers..."
            maxLength={2000}
          />
        </div>

        <div className="rounded-xl border border-border bg-secondary/50 p-3 space-y-2 sticky top-0 z-10 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <span>Checklist progress: {answeredCount} / {applicableItems.length} answered</span>
              {failCount > 0 && <Badge variant="destructive">{failCount} fail</Badge>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAnswers((prev) => {
                  const next = { ...prev };
                  applicableItems.forEach((item) => {
                    if (!next[item.id]?.result) {
                      next[item.id] = {
                        result: 'pass',
                        note: next[item.id]?.note ?? '',
                        photo: next[item.id]?.photo ?? null,
                      };
                    }
                  });
                  return next;
                });
                setClientErrors([]);
                setInvalidItemIds([]);
              }}
              disabled={applicableItems.length === 0 || submitMutation.isPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              Mark unanswered as Pass
            </Button>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={cn('h-full transition-all duration-200', failCount > 0 ? 'bg-destructive' : 'bg-primary')}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {checklistLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : checklistError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            Failed to load the inspection checklist. Close and reopen this dialog to retry.
          </div>
        ) : (
          groups.map((group) => {
            const items = applicableItems.filter((item) => item.applies_to === group.key);
            if (items.length === 0) return null;
            return (
              <section key={group.key} className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {group.title} <span className="font-normal text-muted-foreground">({items.length})</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">{group.description}</p>
                </div>
                <div className="space-y-3">
                  {items.map((item) => {
                    const answer = answers[item.id] ?? { note: '', photo: null };
                    const isInvalid = invalidItemIds.includes(item.id);
                    const noteRequired = answer.result === 'fail';
                    const photoRequiredNow =
                      answer.result === 'fail' || (item.photo_required && answer.result !== 'na');

                    return (
                      <div
                        key={item.id}
                        id={`checklist-item-${item.id}`}
                        className={cn(
                          'rounded-xl border p-3 sm:p-4 space-y-3 transition-colors',
                          isInvalid
                            ? 'border-destructive bg-destructive/[0.03]'
                            : answer.result === 'fail'
                            ? 'border-destructive/40 bg-card'
                            : answer.result === 'pass'
                            ? 'border-success/30 bg-card'
                            : 'border-border bg-card'
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">{item.label}</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SeverityBadge severity={item.severity} />
                              <AppliesToBadge appliesTo={item.applies_to} />
                              {item.photo_required && (
                                <Badge variant="outline">
                                  <Camera className="h-3 w-3 mr-1" />
                                  Photo required
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <Button
                            type="button"
                            size="lg"
                            variant={answer.result === 'pass' ? 'success' : 'outline'}
                            onClick={() => updateAnswer(item.id, { result: 'pass' })}
                            className="h-11 text-sm font-bold"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1.5" />
                            Pass
                          </Button>
                          <Button
                            type="button"
                            size="lg"
                            variant={answer.result === 'fail' ? 'destructive' : 'outline'}
                            onClick={() => updateAnswer(item.id, { result: 'fail' })}
                            className="h-11 text-sm font-bold"
                          >
                            <XCircle className="h-4 w-4 mr-1.5" />
                            Fail
                          </Button>
                          <Button
                            type="button"
                            size="lg"
                            variant={answer.result === 'na' ? 'secondary' : 'outline'}
                            onClick={() => updateAnswer(item.id, { result: 'na' })}
                            className="h-11 text-sm font-bold"
                          >
                            N/A
                          </Button>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">
                            {noteRequired ? (
                              <>Defect / failure note <span className="text-destructive">*</span></>
                            ) : (
                              <>Note <span className="text-muted-foreground font-normal">(optional)</span></>
                            )}
                          </label>
                          <textarea
                            rows={2}
                            value={answer.note}
                            onChange={(e) => updateAnswer(item.id, { note: e.target.value })}
                            className={cn(TEXTAREA_CLASSES, isInvalid && noteRequired && !answer.note.trim() && 'border-destructive')}
                            placeholder={noteRequired ? 'Describe the defect clearly for the repair team...' : 'Add observations if needed...'}
                            maxLength={2000}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground flex items-center gap-1">
                            <Camera className="h-3.5 w-3.5 text-muted-foreground" />
                            Photo {photoRequiredNow ? <span className="text-destructive">*</span> : <span className="text-muted-foreground font-normal">(optional)</span>}
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              ref={(el) => {
                                fileInputRefs.current[item.id] = el;
                              }}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => handlePhotoSelect(item, e.target.files?.[0] ?? null)}
                              className="block w-full max-w-md text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted cursor-pointer"
                            />
                            {answer.photo && (
                              <div className="flex items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-xs text-foreground max-w-full">
                                <span className="truncate max-w-[200px]">{answer.photo.name}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateAnswer(item.id, { photo: null });
                                    if (fileInputRefs.current[item.id]) {
                                      fileInputRefs.current[item.id]!.value = '';
                                    }
                                  }}
                                  className="text-muted-foreground hover:text-destructive"
                                  aria-label={`Remove photo for ${item.label}`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setAnswers({});
            setClientErrors([]);
            setInvalidItemIds([]);
            setServerError(null);
            setIdempotencyKey(createIdempotencyKey());
          }}
          disabled={submitMutation.isPending}
        >
          <RotateCcw className="h-3.5 w-3.5 mr-1" />
          Reset checklist answers
        </Button>
      </div>

      <div className="border-t border-border bg-card p-4 sm:px-6 space-y-3 shrink-0">
        {clientErrors.length > 0 && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-1">
            {clientErrors.map((err, idx) => (
              <p key={idx}>{err}</p>
            ))}
          </div>
        )}
        {serverError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {serverError}
          </div>
        )}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {failCount > 0
              ? `${failCount} item(s) marked Fail will create defects automatically.`
              : 'Unanswered items must be answered before submitting.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={!canSubmit}>
              {submitMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {submitMutation.isPending ? 'Submitting...' : `Submit Inspection (${answeredCount}/${applicableItems.length})`}
            </Button>
          </div>
        </div>
      </div>
    </DialogContent>
  );
}
