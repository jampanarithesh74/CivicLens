import React, { useMemo, useState } from 'react';
import { Check, Copy, Mail, X } from 'lucide-react';
import { Issue } from '../../types/civic';
import { Button } from '../ui/Button';

interface ComplaintDraftModalProps {
  issue: Issue;
  onClose: () => void;
}

export const ComplaintDraftModal: React.FC<ComplaintDraftModalProps> = ({
  issue,
  onClose,
}) => {
  const [copied, setCopied] = useState<'all' | 'subject' | null>(null);

  const subject = useMemo(
    () => `[CivicLens ${issue.id}] ${issue.category} Report — ${issue.department}`,
    [issue.id, issue.category, issue.department],
  );

  const body = useMemo(() => {
    const locationVerification =
      issue.captureSource === 'camera' && issue.locationVerified
        ? `Camera-captured (GPS verified${
            issue.gpsAccuracyMeters !== undefined ? `, ±${issue.gpsAccuracyMeters} m accuracy` : ''
          })`
        : 'Gallery upload (location not verified)';

    const photoNote = issue.imageUrl.startsWith('data:') || (issue.hasBeforePhoto && !issue.imageUrl)
      ? `Stored in CivicLens under ${issue.id} (open the issue page to view and attach the image before sending).`
      : issue.imageUrl
        ? `Photo reference: ${issue.imageUrl.startsWith('http') ? issue.imageUrl : `${window.location.origin}${issue.imageUrl}`}`
        : `No photo attached for ${issue.id}.`;

    const lines = [
      `To: The Grievance Officer, ${issue.department}`,
      ``,
      `I am writing to formally report a civic infrastructure issue recorded via CivicLens.`,
      ``,
      `Complaint ID: ${issue.id}`,
      `Department: ${issue.department}`,
      `Category: ${issue.category}`,
      `Severity: ${issue.severity}`,
      issue.severityReason ? `Severity Reason: ${issue.severityReason}` : null,
      `Reported / Captured Time: ${issue.capturedAt || issue.reportedDate}`,
      `Location: ${issue.location} (${issue.district})`,
      `GPS Coordinates: ${issue.coordinates}`,
      `Location Verification: ${locationVerification}`,
      `Photo Evidence: ${photoNote}`,
      ``,
      `Description:`,
      issue.description,
      ``,
      `Please inspect this location and update the resolution status at your earliest convenience.`,
      ``,
      `Regards,`,
      issue.reportedBy || 'Citizen',
    ].filter((line): line is string => line !== null);

    return lines.join('\n');
  }, [issue]);

  const mailtoHref = useMemo(() => {
    // Recipient intentionally left blank so the user supplies the verified official email manually.
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }, [subject, body]);

  const copyText = async (text: string, type: 'all' | 'subject') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center p-2 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[#071229]/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-mono text-slate-500 truncate">
              {issue.id} · {issue.department}
            </p>
            <h2 id="complaint-modal-title" className="font-display text-base sm:text-lg font-semibold text-[#0B1B3B] truncate">
              Draft Complaint Email
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B1B3B] shrink-0 cursor-pointer"
            aria-label="Close complaint draft"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-6 space-y-4 overflow-y-auto">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
            This draft is not sent automatically. Enter the verified official email address for{' '}
            <strong>{issue.department}</strong> in your email client before sending, and attach
            the report photo manually if sending from a local upload.
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">To</label>
            <div className="min-h-[44px] py-2 px-3.5 rounded-lg border border-dashed border-slate-300 bg-[#F8FAFC] flex items-center text-xs text-slate-500 leading-snug">
              Leave blank — enter official {issue.department} email in your mail client
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="draft-subject" className="text-xs font-medium text-slate-500">
                Subject
              </label>
              <button
                type="button"
                onClick={() => void copyText(subject, 'subject')}
                className="inline-flex items-center gap-1 min-h-[36px] px-2 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
              >
                {copied === 'subject' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied === 'subject' ? 'Copied' : 'Copy subject'}
              </button>
            </div>
            <input
              id="draft-subject"
              type="text"
              readOnly
              value={subject}
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-[#F8FAFC] text-sm text-[#0B1B3B]"
            />
          </div>

          <div>
            <label htmlFor="draft-body" className="block text-xs font-medium text-slate-500 mb-1">
              Message Body
            </label>
            <textarea
              id="draft-body"
              readOnly
              rows={10}
              value={body}
              className="w-full p-3.5 rounded-lg border border-slate-300 bg-[#F8FAFC] text-xs font-mono leading-relaxed text-[#0B1B3B]"
            />
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <Button type="button" variant="ghost" size="md" onClick={onClose} className="w-full sm:w-auto">
            Close
          </Button>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => void copyText(`Subject: ${subject}\n\n${body}`, 'all')}
              className="w-full sm:w-auto"
            >
              {copied === 'all' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied === 'all' ? 'Copied Draft' : 'Copy Full Draft'}
            </Button>
            <a
              href={mailtoHref}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4.5 rounded-lg text-sm font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap w-full sm:w-auto"
            >
              <Mail className="w-4 h-4" />
              Open Email Draft
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
