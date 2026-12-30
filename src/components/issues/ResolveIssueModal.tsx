import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { Issue } from '../../types/civic';
import { compressImageToDataUrl } from '../../utils/geo';
import { Button } from '../ui/Button';
import { IssueImage } from '../ui/IssueImage';

interface ResolveIssueModalProps {
  issue: Issue;
  onClose: () => void;
  onConfirm: (afterImageUrl: string, note: string) => void;
}

export const ResolveIssueModal: React.FC<ResolveIssueModalProps> = ({
  issue,
  onClose,
  onConfirm,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [afterImageUrl, setAfterImageUrl] = useState<string>(issue.afterImageUrl || '');
  const [fileName, setFileName] = useState<string>('');
  const [note, setNote] = useState<string>(issue.resolutionNote || '');
  const [error, setError] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (JPG, PNG, or WebP).');
      return;
    }

    setProcessing(true);
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setAfterImageUrl(compressed);
      setFileName(file.name);
    } catch {
      setError('Could not process that image. Please try another file.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!afterImageUrl) {
      setError('An "after" photo is required to mark this issue as Resolved.');
      return;
    }
    onConfirm(afterImageUrl, note);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071229]/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resolve-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">{issue.id}</p>
            <h2 id="resolve-modal-title" className="font-display text-lg font-semibold text-[#0B1B3B]">
              Resolve Issue with After Photo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B1B3B] cursor-pointer"
            aria-label="Close resolution dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Before photo */}
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">Before (Original Report)</p>
              <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <IssueImage
                  src={issue.imageUrl}
                  alt={`Original report photo for ${issue.title}`}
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
                accept="image/*"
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
                      className="inline-flex items-center gap-1 text-red-700 hover:text-red-800 font-medium shrink-0 cursor-pointer"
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
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Summarize the repair completed by the municipal team..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm text-[#0B1B3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <Button type="button" variant="ghost" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={processing}>
              Confirm Resolution
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
