import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { Issue } from '../../types/civic';
import { compressImageToDataUrl } from '../../utils/geo';
import { Button } from '../ui/Button';
import { IssueImage } from '../ui/IssueImage';

const ALLOWED_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const RESOLUTION_NOTE_MAX = 600;

export type ResolveConfirmResult = { ok: boolean; error?: string } | void;

interface ResolveIssueModalProps {
  issue: Issue;
  onClose: () => void;
  onConfirm: (
    afterImageUrl: string,
    note: string,
  ) => ResolveConfirmResult | Promise<ResolveConfirmResult>;
}

export const ResolveIssueModal: React.FC<ResolveIssueModalProps> = ({
  issue,
  onClose,
  onConfirm,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [afterImageUrl, setAfterImageUrl] = useState<string>(issue.afterImageUrl || '');
  const [fileName, setFileName] = useState<string>('');
  const [note, setNote] = useState<string>((issue.resolutionNote || '').slice(0, RESOLUTION_NOTE_MAX));
  const [error, setError] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      setError('Please upload a JPG, PNG, or WebP image file.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setProcessing(true);
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      if (!/^data:image\/(jpeg|webp|png);base64,/.test(compressed)) {
        setError('Unsupported image format. Please upload a JPG, PNG, or WebP photo.');
        return;
      }
      setAfterImageUrl(compressed);
      setFileName(file.name);
    } catch {
      setError('Could not process that image. Please try another JPG, PNG, or WebP file.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!afterImageUrl) {
      setError('An "after" photo is required to mark this issue as Resolved.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const result = await onConfirm(afterImageUrl, note.slice(0, RESOLUTION_NOTE_MAX));
      if (result && !result.ok) {
        setError(result.error || 'Could not mark this issue as Resolved. Please try again.');
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not mark this issue as Resolved. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center p-2 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[#071229]/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resolve-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-mono text-slate-500">{issue.id}</p>
            <h2 id="resolve-modal-title" className="font-display text-base sm:text-lg font-semibold text-[#0B1B3B] truncate">
              Resolve Issue with After Photo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B1B3B] shrink-0 cursor-pointer"
            aria-label="Close resolution dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Before photo */}
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">Before (Original Report)</p>
              <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <IssueImage
                  src={issue.imageUrl}
                  alt={`Original report photo for ${issue.title}`}
                  issueId={issue.id}
                  photoKind="before"
                  shouldFetch={Boolean(issue.hasBeforePhoto && !issue.imageUrl)}
                  className="w-full h-full"
                />
              </div>
            </div>

            {/* After photo upload */}
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">
                After (Required Resolution Photo)
              </p>
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
              {afterImageUrl ? (
                <div className="space-y-2">
                  <div className="aspect-[4/3] rounded-lg overflow-hidden border border-emerald-300 bg-slate-100">
                    <img
                      src={afterImageUrl}
                      alt="Uploaded after resolution preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 truncate">
                      {fileName || 'Resolution photo ready'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAfterImageUrl('');
                        setFileName('');
                        if (inputRef.current) inputRef.current.value = '';
                      }}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2 text-red-700 hover:text-red-800 font-medium shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={processing}
                  className="w-full aspect-[4/3] rounded-lg border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#2563EB]/60 transition-colors flex flex-col items-center justify-center p-4 text-center cursor-pointer"
                >
                  <ImagePlus className="w-6 h-6 text-[#2563EB] mb-2" strokeWidth={1.75} />
                  <span className="text-xs font-medium text-[#0B1B3B]">
                    {processing ? 'Processing photo...' : 'Upload after photo'}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-1">
                    JPG, PNG, or WebP
                  </span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="resolution-note" className="block text-sm font-medium text-[#0B1B3B] mb-1.5">
              Resolution Note (Optional)
            </label>
            <textarea
              id="resolution-note"
              rows={3}
              maxLength={RESOLUTION_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Summarize the repair completed by the municipal team..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <div className="mt-1 flex justify-end">
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {note.length}/{RESOLUTION_NOTE_MAX}
              </span>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 shrink-0">
          <Button type="button" variant="ghost" size="md" onClick={onClose} disabled={submitting} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={processing || submitting} className="w-full sm:w-auto">
            {submitting ? 'Saving Resolution...' : 'Confirm Resolution'}
          </Button>
        </div>
      </form>
    </div>
  );
};
