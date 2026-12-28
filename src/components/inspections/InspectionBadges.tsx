import React from 'react';
import { CheckCircle2, Clock, ShieldAlert, Wrench, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  InspectionAppliesTo,
  InspectionDefectStatus,
  InspectionResultValue,
  InspectionSeverity,
  InspectionType,
} from '@/types';
import {
  APPLIES_TO_LABELS,
  DEFECT_STATUS_LABELS,
  INSPECTION_TYPE_LABELS,
} from './inspection-utils';

export function InspectionTypeBadge({ type }: { type: InspectionType | string }) {
  const label = INSPECTION_TYPE_LABELS[type as InspectionType] ?? String(type).replace(/_/g, ' ');
  switch (type) {
    case 'pre_trip':
      return <Badge variant="info">{label}</Badge>;
    case 'post_trip':
      return <Badge variant="accent">{label}</Badge>;
    case 'coupling_change':
      return <Badge variant="secondary">{label}</Badge>;
    default:
      return <Badge variant="outline">{label}</Badge>;
  }
}

export function InspectionReviewBadge({
  status,
  verifiedAt,
}: {
  status: string;
  verifiedAt?: string | null;
}) {
  if (verifiedAt || status === 'verified') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" />
        <span>Verified</span>
      </Badge>
    );
  }
  if (status === 'submitted') {
    return (
      <Badge variant="warning">
        <Clock className="h-3 w-3" />
        <span>Awaiting verification</span>
      </Badge>
    );
  }
  return <Badge variant="slate"><span className="capitalize">{status}</span></Badge>;
}

export function SeverityBadge({ severity }: { severity: InspectionSeverity | string }) {
  if (severity === 'critical') {
    return (
      <Badge variant="destructive">
        <ShieldAlert className="h-3 w-3" />
        <span>Critical</span>
      </Badge>
    );
  }
  return <Badge variant="warning"><span>Minor</span></Badge>;
}

export function AppliesToBadge({ appliesTo }: { appliesTo?: InspectionAppliesTo | string | null }) {
  const key = (appliesTo || 'head') as InspectionAppliesTo;
  return <Badge variant="slate">{APPLIES_TO_LABELS[key] ?? key}</Badge>;
}

export function ResultValueBadge({ value }: { value: InspectionResultValue | string }) {
  switch (value) {
    case 'pass':
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          <span>Pass</span>
        </Badge>
      );
    case 'fail':
      return (
        <Badge variant="destructive">
          <XCircle className="h-3 w-3" />
          <span>Fail</span>
        </Badge>
      );
    default:
      return <Badge variant="slate"><span>N/A</span></Badge>;
  }
}

export function DefectStatusBadge({ status }: { status: InspectionDefectStatus | string }) {
  const label = DEFECT_STATUS_LABELS[status as InspectionDefectStatus] ?? status;
  switch (status) {
    case 'open':
      return (
        <Badge variant="destructive">
          <ShieldAlert className="h-3 w-3" />
          <span>{label}</span>
        </Badge>
      );
    case 'in_repair':
      return (
        <Badge variant="warning">
          <Wrench className="h-3 w-3" />
          <span>{label}</span>
        </Badge>
      );
    case 'fixed':
      return (
        <Badge variant="info">
          <Clock className="h-3 w-3" />
          <span>{label}</span>
        </Badge>
      );
    case 'verified':
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          <span>{label}</span>
        </Badge>
      );
    default:
      return <Badge variant="slate">{label}</Badge>;
  }
}
