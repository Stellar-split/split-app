import React, { useState } from 'react';
import { Invoice } from '../types/invoice';
import ImageGallery, { GalleryImage } from './ImageGallery';

interface InvoiceDetailProps {
  invoice: Invoice;
  images?: GalleryImage[];
  onEdit?: (invoice: Invoice) => void;
  onPay?: (invoice: Invoice) => void;
  onVerify?: (invoice: Invoice) => void;
  onCopy?: (invoice: Invoice) => void;
  onShare?: (invoice: Invoice) => void;
  onBack?: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  pending: 'Pending',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'Cancelled',
  verified: 'Verified',
};

const formatAmount = (amount: number | string | undefined, currency?: string): string => {
  if (amount === undefined || amount === null) return '-';
  const numeric = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(numeric)) return String(amount);
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD',
    }).format(numeric);
  } catch {
    return `${numeric.toFixed(2)} ${currency || 'USD'}`;
  }
};

const formatDate = (date: string | Date | undefined): string => {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString();
};

const InvoiceDetail: React.FC<InvoiceDetailProps> = ({
  invoice,
  images,
  onEdit,
  onPay,
  onVerify,
  onCopy,
  onShare,
  onBack,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Invoice>(invoice);

  React.useEffect(() => {
    setDraft(invoice);
  }, [invoice]);

  const handleChange = (field: keyof Invoice, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    setIsEditing(false);
    onEdit?.(draft);
  };

  const handleCancel = () => {
    setDraft(invoice);
    setIsEditing(false);
  };

  const status = (draft.status || invoice.status || 'draft').toString().toLowerCase();
  const statusLabel = STATUS_LABELS[status] || status;

  const invoiceWithImages = draft as Invoice & {
    logo?: string;
    logoUrl?: string;
    branding?: { logo?: string; logoUrl?: string };
    image?: string;
    imageUrl?: string;
    attachments?: Array<{ url?: string; src?: string; name?: string }>;
  };
  const logoUrl =
    invoiceWithImages.logo ||
    invoiceWithImages.logoUrl ||
    invoiceWithImages.branding?.logo ||
    invoiceWithImages.branding?.logoUrl;
  const imageUrl = invoiceWithImages.image || invoiceWithImages.imageUrl;
  const attachments = Array.isArray(invoiceWithImages.attachments)
    ? invoiceWithImages.attachments
    : [];

  return (
    <div className="invoice-detail" data-testid="invoice-detail">
      <div className="invoice-detail__header">
        {onBack && (
          <button type="button" onClick={onBack} data-testid="back-button">
            Back
          </button>
        )}
        <h2>Invoice {draft.number || draft.id}</h2>
        <span
          className={`invoice-status invoice-status--${status}`}
          data-testid="invoice-status"
        >
          {statusLabel}
        </span>
      </div>

      {logoUrl && (
        <div className="invoice-detail__logo">
          <OptimizedImage
            src={logoUrl}
            alt={`${draft.client || 'Invoice'} logo`}
            sizes="(max-width: 600px) 120px, 200px"
            width={200}
            height={80}
            loading="lazy"
            data-testid="invoice-logo"
          />
        </div>
      )}

      {imageUrl && (
        <div className="invoice-detail__image">
          <OptimizedImage
            src={imageUrl}
            alt={draft.description || `Invoice ${draft.number || draft.id} image`}
            sizes="(max-width: 600px) 100vw, 600px"
            loading="lazy"
            data-testid="invoice-image"
          />
        </div>
      )}

      {attachments.length > 0 && (
        <div className="invoice-detail__attachments">
          {attachments.map((attachment, index) => {
            const src = attachment.url || attachment.src;
            if (!src) return null;
            return (
              <OptimizedImage
                key={`${src}-${index}`}
                src={src}
                alt={attachment.name || `Invoice attachment ${index + 1}`}
                sizes="(max-width: 600px) 50vw, 240px"
                loading="lazy"
                data-testid={`invoice-attachment-${index}`}
              />
            );
          })}
        </div>
      )}

      <div className="invoice-detail__actions">
        {!isEditing && (
          <button type="button" onClick={() => setIsEditing(true)} data-testid="edit-button">
            Edit
          </button>
        )}
        {isEditing && (
          <>
            <button type="button" onClick={handleSave} data-testid="save-button">
              Save
            </button>
            <button type="button" onClick={handleCancel} data-testid="cancel-button">
              Cancel
            </button>
          </>
        )}
        <button type="button" onClick={() => onPay?.(draft)} data-testid="pay-button">
          Pay
        </button>
        <button type="button" onClick={() => onVerify?.(draft)} data-testid="verify-button">
          Verify
        </button>
        <button type="button" onClick={() => onCopy?.(draft)} data-testid="copy-button">
          Copy
        </button>
        <button type="button" onClick={() => onShare?.(draft)} data-testid="share-button">
          Share
        </button>
      </div>

      <div className="invoice-detail__fields">
        <div className="invoice-detail__field">
          <label htmlFor="invoice-number">Invoice Number</label>
          {isEditing ? (
            <input
              id="invoice-number"
              value={draft.number || ''}
              onChange={(e) => handleChange('number', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-number">{draft.number || '-'}</span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-client">Client</label>
          {isEditing ? (
            <input
              id="invoice-client"
              value={draft.client || ''}
              onChange={(e) => handleChange('client', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-client">{draft.client || '-'}</span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-amount">Amount</label>
          {isEditing ? (
            <input
              id="invoice-amount"
              type="number"
              value={draft.amount ?? ''}
              onChange={(e) => handleChange('amount', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-amount">
              {formatAmount(draft.amount, draft.currency)}
            </span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-currency">Currency</label>
          {isEditing ? (
            <input
              id="invoice-currency"
              value={draft.currency || ''}
              onChange={(e) => handleChange('currency', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-currency">{draft.currency || '-'}</span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-status-field">Status</label>
          {isEditing ? (
            <select
              id="invoice-status-field"
              value={draft.status || 'draft'}
              onChange={(e) => handleChange('status', e.target.value)}
            >
              {Object.keys(STATUS_LABELS).map((key) => (
                <option key={key} value={key}>
                  {STATUS_LABELS[key]}
                </option>
              ))}
            </select>
          ) : (
            <span data-testid="invoice-status-field">{statusLabel}</span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-due-date">Due Date</label>
          {isEditing ? (
            <input
              id="invoice-due-date"
              type="date"
              value={draft.dueDate ? String(draft.dueDate).slice(0, 10) : ''}
              onChange={(e) => handleChange('dueDate', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-due-date">{formatDate(draft.dueDate)}</span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-issue-date">Issue Date</label>
          {isEditing ? (
            <input
              id="invoice-issue-date"
              type="date"
              value={draft.issueDate ? String(draft.issueDate).slice(0, 10) : ''}
              onChange={(e) => handleChange('issueDate', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-issue-date">{formatDate(draft.issueDate)}</span>
          )}
        </div>

        <div className="invoice-detail__field">
          <label htmlFor="invoice-description">Description</label>
          {isEditing ? (
            <textarea
              id="invoice-description"
              value={draft.description || ''}
              onChange={(e) => handleChange('description', e.target.value)}
            />
          ) : (
            <span data-testid="invoice-description">{draft.description || '-'}</span>
          )}
        </div>
      </div>

      {images && images.length > 0 && (
        <div className="invoice-detail__gallery" data-testid="invoice-gallery">
          <ImageGallery images={images} />
        </div>
      )}
    </div>
  );
};

export default InvoiceDetail;
