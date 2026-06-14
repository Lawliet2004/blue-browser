import { X, ShieldCheck, ShieldAlert, Calendar, User, Globe, Hash } from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import type { CertificateInfo } from '@shared/tab-types';

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  certificate: CertificateInfo | null;
  origin: string;
}

export function CertificateModal({ open, onClose, certificate, origin }: CertificateModalProps) {
  if (!certificate) return null;

  const formatDate = (ts: number) => {
    return new Date(ts * 1000).toLocaleString(undefined, {
      dateStyle: 'long',
      timeStyle: 'medium',
    });
  };

  const isExpired = Date.now() / 1000 > certificate.validTo;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Certificate Viewer"
      width="md"
    >
      <div className="flex flex-col gap-6 pt-2">
        {/* Status Header */}
        <div className="flex items-center gap-3 p-4 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-border-subtle">
          {isExpired ? (
            <ShieldAlert size={32} className="text-red-500" />
          ) : (
            <ShieldCheck size={32} className="text-emerald-500" />
          )}
          <div>
            <div className="font-bold text-sm text-text-primary">
              {isExpired ? 'This certificate has expired' : 'This certificate is valid'}
            </div>
            <div className="text-xs text-text-secondary mt-0.5">
              Issued to: {origin}
            </div>
          </div>
        </div>

        {/* Certificate Details */}
        <div className="space-y-6">
          {/* Subject */}
          <section>
            <div className="flex items-center gap-2 mb-2 text-text-secondary uppercase tracking-widest text-[10px] font-bold">
              <User size={12} /> Issued To
            </div>
            <div className="space-y-2 pl-5">
              <DetailRow label="Common Name (CN)" value={certificate.subjectName} />
            </div>
          </section>

          {/* Issuer */}
          <section>
            <div className="flex items-center gap-2 mb-2 text-text-secondary uppercase tracking-widest text-[10px] font-bold">
              <Globe size={12} /> Issued By
            </div>
            <div className="space-y-2 pl-5">
              <DetailRow label="Common Name (CN)" value={certificate.issuerName} />
            </div>
          </section>

          {/* Validity */}
          <section>
            <div className="flex items-center gap-2 mb-2 text-text-secondary uppercase tracking-widest text-[10px] font-bold">
              <Calendar size={12} /> Validity Period
            </div>
            <div className="space-y-2 pl-5">
              <DetailRow label="Issued On" value={formatDate(certificate.validFrom)} />
              <DetailRow 
                label="Expires On" 
                value={formatDate(certificate.validTo)} 
                className={isExpired ? 'text-red-500 font-bold' : ''}
              />
            </div>
          </section>

          {/* Fingerprints */}
          <section>
            <div className="flex items-center gap-2 mb-2 text-text-secondary uppercase tracking-widest text-[10px] font-bold">
              <Hash size={12} /> Fingerprints
            </div>
            <div className="space-y-2 pl-5">
              <DetailRow 
                label="SHA-256" 
                value={certificate.fingerprint} 
                className="font-mono break-all text-[11px]" 
              />
              <DetailRow 
                label="Serial Number" 
                value={certificate.serialNumber} 
                className="font-mono break-all text-[11px]" 
              />
            </div>
          </section>
        </div>

        <div className="flex justify-end pt-4">
          <Button onClick={onClose} variant="secondary">Close</Button>
        </div>
      </div>
    </Modal>
  );
}

function DetailRow({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="text-[10px] text-text-muted font-medium">{label}</div>
      <div className={`text-xs text-text-primary ${className}`}>{value}</div>
    </div>
  );
}
