export type UserRole = 'super_admin' | 'owner' | 'manager' | 'accountant' | 'driver' | 'supervisor';

export interface User {
  id: number;
  organization_id: number | null;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  driver_id?: number | null;
  organization?: Organization | null;
}

export interface SaasOrganization {
  id: number;
  name: string;
  slug: string;
  category: string;
  currency: string;
  timezone: string;
  status: 'ACTIVE' | 'EXPIRED' | 'BLOCKED' | 'LIFETIME VIP';
  is_blocked: boolean;
  is_lifetime_vip: boolean;
  is_expired: boolean;
  subscription_plan: 'Monthly' | 'Yearly' | 'Lifetime';
  subscription_price: number;
  subscription_expires_at: string | null;
  users_count: number;
  drivers_count: number;
  trucks_count: number;
  trips_count: number;
  owner: {
    id: number;
    name: string;
    email: string;
    phone?: string | null;
  } | null;
  created_at?: string | null;
}

export interface Organization {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  tax_pin?: string | null;
  bank_details?: string | null;
  slug: string;
  currency: string;
  timezone: string;
  fuel_alert_threshold_pct?: number;
}

export type TruckStatus = 'available' | 'on_trip' | 'maintenance' | 'inactive';

export type TrailerStatus = 'available' | 'in_use' | 'maintenance' | 'inactive';

export interface Trailer {
  id: number;
  organization_id: number;
  reg_number: string;
  type: string;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  capacity_tons: number;
  tare_weight_tons?: number | null;
  status: TrailerStatus;
  version?: number;
  trips_count?: number;
  active_assignment?: TruckTrailerAssignment | null;
  assignments?: TruckTrailerAssignment[];
  trips?: Trip[];
  created_at?: string;
  updated_at?: string;
}

export interface TruckTrailerAssignment {
  id: number;
  organization_id: number;
  truck_id: number;
  trailer_id: number;
  truck?: Truck;
  trailer?: Trailer;
  coupled_at: string;
  uncoupled_at?: string | null;
  odometer_at_couple?: number | null;
  odometer_at_uncouple?: number | null;
  coupled_by?: number | null;
  uncoupled_by?: number | null;
  coupled_by_user?: Pick<User, 'id' | 'name'> | null;
  uncoupled_by_user?: Pick<User, 'id' | 'name'> | null;
  couple_notes?: string | null;
  uncouple_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Truck {
  id: number;
  organization_id: number;
  reg_number: string;
  make: string;
  model: string;
  year: number;
  type: string;
  capacity_tons: number;
  has_odometer?: boolean;
  odometer_km?: number | null;
  status: TruckStatus;
  inspection_hold_at?: string | null;
  version?: number;
  total_trips?: number;
  completed_trips?: number;
  total_mileage_km?: number;
  trips_count?: number;
  insurance_expiry?: string | null;
  insurance_alert?: 'expired' | 'expiring' | 'ok' | 'none';
  port_pass_no?: string | null;
  port_pass_expiry?: string | null;
  port_pass_alert?: 'expired' | 'expiring' | 'ok' | 'none';
  created_at?: string;
  updated_at?: string;
  current_assignment?: TruckTrailerAssignment | null;
  trailer_assignments?: TruckTrailerAssignment[];
  trips?: Trip[];
  maintenance_records?: MaintenanceRecord[];
  compliance_documents?: ComplianceDocument[];
}

export type DriverStatus = 'active' | 'on_trip' | 'on_leave' | 'inactive';

export interface Driver {
  id: number;
  organization_id: number;
  user_id?: number | null;
  name: string;
  phone: string;
  id_number?: string | null;
  licence_no: string;
  licence_expiry: string;
  port_pass_no?: string | null;
  port_pass_expiry?: string | null;
  port_pass_alert?: 'expired' | 'expiring' | 'ok' | 'none';
  status: DriverStatus;
  version?: number;
  total_trips?: number;
  completed_trips?: number;
  total_mileage_km?: number;
  user?: User;
  trips?: Trip[];
  advances?: DriverAdvance[];
  compliance_documents?: ComplianceDocument[];
}

export interface Customer {
  id: number;
  organization_id: number;
  name: string;
  phone: string;
  email?: string | null;
  payment_terms_days: number;
  version?: number;
  total_trips?: number;
  total_invoiced?: number;
  total_paid?: number;
  balance_owed?: number;
  aging?: {
    current: number;
    days_1_30: number;
    days_31_60: number;
    days_61_90: number;
    days_90_plus: number;
  };
  invoices?: Invoice[];
  trips?: Trip[];
}

export type TripStatus = 'planned' | 'in_transit' | 'delivered' | 'invoiced' | 'paid' | 'delivered_and_cleared' | 'cancelled';

export type TripTaxType = 'local' | 'transit';

export interface Trip {
  id: number;
  organization_id: number;
  reference: string;
  truck_id: number;
  truck?: Truck;
  trailer_id?: number | null;
  trailer?: Trailer | null;
  driver_id: number;
  driver?: Driver;
  customer_id: number;
  customer?: Customer;
  origin: string;
  destination: string;
  cargo_description: string;
  cargo_weight_tons: number;
  agreed_rate: number;
  trip_type?: TripTaxType;
  tax_rate?: number;
  credit_note_amount?: number;
  net_revenue?: number;
  start_date: string;
  end_date?: string | null;
  start_odometer: number;
  end_odometer?: number | null;
  total_distance_km: number;
  status: TripStatus;
  version?: number;
  is_rate_locked?: boolean;
  is_expenses_locked?: boolean;
  is_cleared?: boolean;
  has_active_unlock?: boolean;
  notes?: string | null;
  is_container_trip?: boolean;
  expected_container_count?: number | null;
  approved_expenses_total: number;
  contribution: number;
  created_at?: string;
  updated_at?: string;
  documents?: TripDocument[];
  expenses?: TripExpense[];
  advances?: DriverAdvance[];
  invoice?: Invoice;
}

export type ExpenseCategory =
  | 'fuel'
  | 'allowance'
  | 'toll'
  | 'county_levy_cess'
  | 'border_fees'
  | 'loading_offloading'
  | 'repairs'
  | 'other'
  | (string & {});

export type ExpenseStatus = 'pending' | 'approved' | 'rejected';

export interface FuelAnalysis {
  is_fuel: boolean;
  distance_km?: number;
  litres?: number;
  km_per_litre?: number | null;
  rolling_average_kml?: number | null;
  threshold_pct?: number;
  is_anomaly: boolean;
  deviation_pct?: number;
  warning?: string | null;
  reason?: string | null;
}

export interface TripExpense {
  id: number;
  organization_id: number;
  trip_id: number;
  trip_reference?: string;
  category: ExpenseCategory;
  amount: number;
  litres?: number | null;
  odometer_at_fill?: number | null;
  receipt_path?: string | null;
  receipts?: Array<{ id?: number; path?: string; url?: string; name?: string } | string>;
  entered_by: number;
  entered_by_name?: string;
  status: ExpenseStatus;
  rejection_reason?: string | null;
  notes?: string | null;
  version?: number;
  incurred_at: string;
  created_at?: string;
  fuel_analysis?: FuelAnalysis;
}

export type AdvanceStatus = 'open' | 'settled';

export interface AdvanceAdjustment {
  id: number;
  organization_id: number;
  driver_advance_id: number;
  amount: number;
  type: 'additional_advance' | 'reversal_credit';
  reason: string;
  created_by?: number;
  creator?: { id: number; name: string };
  created_at?: string;
}

export interface DriverAdvance {
  id: number;
  organization_id: number;
  trip_id: number;
  trip_reference?: string;
  driver_id: number;
  driver_name?: string;
  amount_given: number;
  total_adjustments?: number;
  adjusted_amount_given?: number;
  expenses_accepted: number;
  amount_returned: number;
  balance_remaining: number;
  status: AdvanceStatus;
  is_locked?: boolean;
  version?: number;
  settled_at?: string | null;
  notes?: string | null;
  created_at?: string;
  adjustments?: AdvanceAdjustment[];
}

export type InvoiceStatus = 'unpaid' | 'part_paid' | 'paid' | 'overdue';

export interface CreditNote {
  id: number;
  organization_id: number;
  invoice_id: number;
  number: string;
  trip_type?: TripTaxType;
  subtotal?: number;
  tax_rate?: number;
  tax_amount?: number;
  amount: number;
  reason: string;
  issued_by?: number;
  status: 'applied' | 'voided';
  created_at?: string;
}

export interface Invoice {
  id: number;
  organization_id: number;
  customer_id: number;
  customer_name?: string;
  customer?: Customer;
  trip_id: number;
  trip_reference?: string;
  trip?: Trip;
  number: string;
  trip_type?: TripTaxType;
  subtotal?: number;
  tax_rate?: number;
  tax_amount?: number;
  amount: number;
  total_paid: number;
  total_credited?: number;
  balance_due: number;
  is_amount_locked?: boolean;
  version?: number;
  due_date: string;
  status: InvoiceStatus;
  notes?: string | null;
  created_at?: string;
  payments?: Payment[];
  credit_notes?: CreditNote[];
}

export interface Payment {
  id: number;
  organization_id: number;
  invoice_id: number;
  amount: number;
  method: 'cash' | 'mpesa' | 'bank';
  bank_name?: string | null;
  cheque_number?: string | null;
  transaction_code?: string | null;
  payer_name?: string | null;
  proof_path?: string | null;
  notes?: string | null;
  reference?: string | null;
  status?: 'valid' | 'voided';
  void_reason?: string | null;
  voided_at?: string | null;
  voided_by_name?: string | null;
  paid_at: string;
  created_at?: string;
}

export interface MaintenanceRecord {
  id: number;
  organization_id: number;
  truck_id: number;
  truck?: Truck;
  type: string;
  cost: number;
  odometer: number;
  date: string;
  next_due_date?: string | null;
  next_due_km?: number | null;
  notes?: string | null;
}

export interface ComplianceDocument {
  id: number;
  organization_id: number;
  truck_id?: number | null;
  driver_id?: number | null;
  truck?: Truck;
  driver?: Driver;
  type: 'insurance' | 'ntsa_inspection' | 'licence' | 'speed_governor' | 'permit' | 'other';
  document_number?: string | null;
  expiry_date: string;
  days_until_expiry: number;
  is_expired: boolean;
  is_expiring_soon: boolean;
  notes?: string | null;
}

export interface AuditLog {
  id: number;
  organization_id: number;
  user_id?: number | null;
  user?: {
    id: number;
    name: string;
    email: string;
    role: string;
  };
  auditable_type: string;
  auditable_id: number;
  action: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  reason?: string | null;
  ip_address?: string | null;
  created_at: string;
}

export interface DashboardStats {
  period: {
    from: string;
    to: string;
  };
  kpis: {
    active_trips: number;
    trips_this_month: number;
    agreed_revenue?: number;
    credit_note_amount?: number;
    revenue: number;
    net_revenue?: number;
    direct_costs: number;
    contribution: number;
    contribution_margin_pct: number;
    outstanding_invoices: number;
    overdue_invoices: number;
    overdue_count: number;
  };
  trips_per_truck: TripsPerTruckReport;
  top_trucks: TruckReportStat[];
  bottom_trucks: TruckReportStat[];
  alerts: DashboardAlert[];
  recent_trips: Trip[];
}

export interface DashboardAlert {
  id: string;
  type: 'document_expiry' | 'maintenance_due' | 'overdue_invoice' | 'fuel_anomaly';
  severity: 'critical' | 'high' | 'warning';
  title: string;
  message: string;
  date?: string | null;
  entity?: string | null;
}

export interface TruckReportStat {
  truck_id: number;
  reg_number: string;
  make: string;
  model: string;
  status: TruckStatus;
  capacity_tons: number;
  period: {
    from: string;
    to: string;
    days_in_period: number;
  };
  trips_made: number;
  total_km: number;
  agreed_revenue?: number;
  credit_note_amount?: number;
  revenue: number;
  net_revenue?: number;
  expenses: number;
  contribution: number;
  days_on_trip: number;
  utilisation_pct: number;
  days_since_last_trip?: number | null;
}

export interface TripsPerTruckReport {
  period: {
    from: string;
    to: string;
    days: number;
  };
  summary: {
    total_trucks: number;
    total_trips_made: number;
    total_km: number;
    total_agreed_revenue?: number;
    total_credit_notes?: number;
    total_revenue: number;
    total_net_revenue?: number;
    total_expenses: number;
    total_contribution: number;
    average_utilisation_pct: number;
  };
  trucks: TruckReportStat[];
}

export type TripDocumentType =
  | 'delivery_note'
  | 'container_interchange'
  | 'waybill'
  | 'bill_of_lading'
  | 'customs_release'
  | 'weighbridge_ticket'
  | 'proof_of_delivery';

export type TripDocumentStatus = 'pending' | 'received' | 'verified';
export type ContainerSize = '20' | '40' | '40HC';
export type ContainerType = 'dry' | 'reefer' | 'other';
export type InterchangeDirection = 'out' | 'in';

export interface TripDocumentFile {
  id: number;
  trip_document_id: number;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  page_count?: number;
  page_order: number;
  replaced_by_file_id?: number | null;
  is_current: boolean;
  is_image?: boolean;
  is_pdf?: boolean;
  download_url: string;
  page_urls?: string[];
  uploaded_by?: number;
  uploaded_at?: string;
}

export interface TripDocument {
  id: number;
  organization_id: number;
  trip_id: number;
  trip?: Trip;
  type: TripDocumentType;
  type_label: string;
  document_number: string;
  normalized_document_number: string;
  issued_date: string;
  status: TripDocumentStatus;
  status_label: string;
  notes?: string | null;

  // Delivery note specific
  receiver_name?: string | null;
  receiver_phone?: string | null;
  delivered_at?: string | null;
  delivery_location?: string | null;
  condition_notes?: string | null;
  signed?: boolean;

  // Container interchange specific
  container_number?: string | null;
  normalized_container_number?: string | null;
  container_size?: ContainerSize | null;
  container_type?: ContainerType | null;
  seal_number?: string | null;
  interchange_direction?: InterchangeDirection | null;
  depot_or_terminal?: string | null;
  interchange_datetime?: string | null;
  free_days_end_date?: string | null;
  iso_check_digit_overridden?: boolean;
  iso_override_reason?: string | null;
  duplicate_override_reason?: string | null;

  // Concurrency & verification
  version: number;
  verified_by?: number | null;
  verified_at?: string | null;
  verified_by_user?: { id: number; name: string } | null;
  created_by?: number;
  created_by_user?: { id: number; name: string } | null;
  created_at?: string;
  updated_at?: string;

  // Files
  files?: TripDocumentFile[];
  current_files?: TripDocumentFile[];
  file_count?: number;
}

export interface StagedUploadResponse {
  status: string;
  data: {
    token: string;
    file_name: string;
    original_name: string;
    size_bytes: number;
    mime_type: string;
    sha256?: string;
  };
}


// ── Advancement C: Trip Profit Sheet ──────────────────────────────────────────

export interface TripProfitRow {
  id: number;
  reference: string;
  date: string;
  truck_reg: string;
  driver_name: string;
  customer_name: string;
  route: string;
  agreed_revenue?: number;
  credit_note_amount?: number;
  revenue: number;
  net_revenue?: number;
  fuel: number;
  allowance: number;
  tolls_levies: number;
  other_direct: number;
  total_direct_costs: number;
  contribution: number;
  margin_pct: number | null;
  is_negative: boolean;
  pending_expenses_count: number;
  month_group: string;
  status: string;
}

export interface TripProfitSummary {
  trips_count: number;
  agreed_revenue?: number;
  credit_note_amount?: number;
  revenue: number;
  net_revenue?: number;
  fuel_cost: number;
  allowance_cost: number;
  tolls_levies_cost: number;
  other_direct_cost: number;
  total_direct_costs: number;
  contribution: number;
  margin_pct: number | null;
  avg_contribution_per_trip: number;
  pending_expenses_count: number;
  total_km: number;
  head_repair_cost?: number;
  trailer_repair_cost?: number;
  total_repair_cost?: number;
  net_profit_after_repairs?: number;
}

export interface TripProfitGroup {
  group_key: string;
  group_type: string;
  label: string;
  subtotal: TripProfitSummary;
  items: TripProfitRow[];
}

export interface TruckSummary {
  truck_reg: string;
  truck_id: number;
  trips_made: number;
  total_km: number;
  agreed_revenue?: number;
  credit_note_amount?: number;
  revenue: number;
  net_revenue?: number;
  direct_costs: number;
  contribution: number;
  margin_pct: number | null;
  contribution_per_trip: number;
}

export interface TripProfitReport {
  summary: TripProfitSummary;
  trips: TripProfitRow[];
  all_matching_trips: TripProfitRow[];
  groups: TripProfitGroup[];
  filters_applied: Record<string, unknown>;
  pagination: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
  };
  truck_summaries: TruckSummary[];
}

export interface ReportExport {
  id: number;
  status: 'queued' | 'processing' | 'ready' | 'failed';
  format: 'pdf' | 'csv';
  scope: 'filtered' | 'all';
  row_count: number;
  file_name?: string;
  download_url?: string;
  error_message?: string;
}

// ── Advancement C: Missing Entries ────────────────────────────────────────────

export interface DataIssue {
  id: number;
  rule_key: string;
  subject_type: string;
  subject_id: number;
  truck?: { id: number; reg_number: string } | null;
  driver?: { id: number; name: string } | null;
  trip?: { id: number; reference: string; route: string } | null;
  status: 'open' | 'resolved' | 'dismissed';
  detected_at: string;
  days_outstanding: number;
  resolved_at?: string | null;
  dismissed_reason?: string | null;
  dismissed_by?: string | null;
  assigned_to?: { id: number; name: string } | null;
  meta: Record<string, unknown>;
}

export interface MissingEntriesSummary {
  total_open: number;
  by_category: Record<string, number>;
  oldest_age_days: number;
  data_completeness_pct: number;
  total_trips: number;
  clean_trips: number;
}

export interface MissingEntriesResponse {
  data: DataIssue[];
  summary: MissingEntriesSummary;
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface OrganizationRuleSetting {
  rule_key: string;
  label: string;
  category: string;
  enabled: boolean;
  threshold_days: number | null;
  threshold_amount: number | null;
  description: string;
}

export type InspectionType = 'pre_trip' | 'post_trip' | 'coupling_change' | 'workshop';
export type InspectionResultValue = 'pass' | 'fail' | 'na';
export type InspectionSeverity = 'critical' | 'minor';
export type InspectionDefectStatus = 'open' | 'in_repair' | 'fixed' | 'verified';
export type InspectionAppliesTo = 'head' | 'trailer' | 'coupling';

export interface InspectionChecklistItem {
  id: number;
  organization_id?: number | null;
  applies_to: InspectionAppliesTo;
  label: string;
  severity: InspectionSeverity;
  photo_required: boolean;
  active?: boolean;
  sort_order?: number;
}

export interface InspectionResult {
  id: number;
  inspection_id: number;
  checklist_item_id: number;
  applies_to?: InspectionAppliesTo | null;
  label_snapshot: string;
  severity_snapshot: InspectionSeverity;
  photo_required_snapshot: boolean;
  result: InspectionResultValue;
  note?: string | null;
  photo_disk?: string | null;
  photo_path?: string | null;
  photo_cloudinary_public_id?: string | null;
  photo_original_name?: string | null;
  photo_mime_type?: string | null;
  photo_file_size?: number | null;
  checklist_item?: InspectionChecklistItem | null;
  defect?: InspectionDefect | null;
}

export interface Inspection {
  id: number;
  organization_id: number;
  type: InspectionType;
  truck_id: number;
  trailer_id?: number | null;
  trip_id?: number | null;
  driver_id?: number | null;
  submitted_by?: number | null;
  odometer_km?: number | null;
  location?: string | null;
  status: string;
  submitted_at?: string | null;
  idempotency_key?: string | null;
  verified_by?: number | null;
  verified_at?: string | null;
  notes?: string | null;
  open_defects_count?: number;
  truck?: { id: number; reg_number: string; status?: TruckStatus } | null;
  trailer?: { id: number; reg_number: string } | null;
  driver?: { id: number; name: string } | null;
  submittedBy?: { id: number; name: string } | null;
  verifiedBy?: { id: number; name: string } | null;
  results?: InspectionResult[];
  defects?: InspectionDefect[];
}

export interface InspectionDefect {
  id: number;
  organization_id: number;
  inspection_id: number;
  inspection_result_id?: number | null;
  applies_to?: InspectionAppliesTo | null;
  truck_id?: number | null;
  trailer_id?: number | null;
  severity: InspectionSeverity;
  status: InspectionDefectStatus;
  description: string;
  fix_note?: string | null;
  repair_cost?: string | number | null;
  is_blocking?: boolean;
  reported_by?: number | null;
  reported_at?: string | null;
  fixed_by?: number | null;
  fixed_at?: string | null;
  verified_by?: number | null;
  verified_at?: string | null;
  truck?: { id: number; reg_number: string } | null;
  trailer?: { id: number; reg_number: string } | null;
  inspection?: { id: number; type: InspectionType; submitted_at?: string | null; truck_id?: number | null; trailer_id?: number | null } | null;
  result?: { id: number; inspection_id?: number; label_snapshot: string; note?: string | null; photo_cloudinary_public_id?: string | null } | null;
  reportedBy?: { id: number; name: string } | null;
  fixedBy?: { id: number; name: string } | null;
  verifiedBy?: { id: number; name: string } | null;
}

export interface PaginatorMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number | null;
  to?: number | null;
}

export type PaginatorResponse<T> = PaginatorMeta & {
  data: T[];
  meta?: PaginatorMeta;
};

