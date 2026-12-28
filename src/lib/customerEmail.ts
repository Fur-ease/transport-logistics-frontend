import { fetchProtectedApiBlob } from '@/lib/api';
import { formatKES } from '@/lib/formatters';

export interface PaymentFollowUpCustomer {
  id: number;
  name: string;
  email?: string | null;
  balance_owed?: number | null;
}

export async function openPaymentFollowUpEmail(
  customer: PaymentFollowUpCustomer,
  organizationName?: string | null
): Promise<void> {
  if (!customer.email) {
    throw new Error('This customer has no email address on file.');
  }

  const blob = await fetchProtectedApiBlob(`/customers/${customer.id}/statement/pdf`);
  const slug = customer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'customer';
  const filename = `statement-${slug}.pdf`;

  const downloadUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement('a');
  downloadLink.href = downloadUrl;
  downloadLink.download = filename;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);

  const balance = Number(customer.balance_owed ?? 0);
  const sender = organizationName || localStorage.getItem('haultrack_impersonated_org_name') || '';
  const subject = `Payment Follow-Up — Account Statement (${customer.name})`;
  const body = [
    `Dear ${customer.name},`,
    '',
    'I hope you are well.',
    '',
    `We are following up on the outstanding balance of ${formatKES(balance)} on your account. Please find your account statement (${filename}) downloaded and ready to attach to this email for your review.`,
    '',
    'Kindly arrange payment at your earliest convenience, or let us know if you have any questions or discrepancies.',
    '',
    'Thank you for your business.',
    '',
    'Regards,',
    sender || 'Accounts Team',
  ].join('\n');

  const mailto = `mailto:${encodeURIComponent(customer.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.location.href = mailto;
}
