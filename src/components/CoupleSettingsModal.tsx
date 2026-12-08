import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { saveWeddingConfig } from '../services/weddingService';
import { FIELD_LIMITS, type WeddingConfig } from '../types';

interface CoupleSettingsModalProps {
  isOpen: boolean;
  config: Omit<WeddingConfig, 'updatedBy' | 'updatedAt'>;
  onClose: () => void;
  onSaved: () => void;
}

export function CoupleSettingsModal({
  isOpen,
  config,
  onClose,
  onSaved,
}: CoupleSettingsModalProps) {
  const [coupleNames, setCoupleNames] = useState(config.coupleNames);
  const [weddingDate, setWeddingDate] = useState(config.weddingDate);
  const [venue, setVenue] = useState(config.venue);
  const [welcomeNote, setWelcomeNote] = useState(config.welcomeNote);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCoupleNames(config.coupleNames);
      setWeddingDate(config.weddingDate);
      setVenue(config.venue);
      setWelcomeNote(config.welcomeNote);
      setError(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      await saveWeddingConfig({
        coupleNames,
        weddingDate,
        venue,
        welcomeNote,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update wedding details.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="couple-settings-title"
    >
      <div className="bg-white border border-zinc-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <h2 id="couple-settings-title" className="font-display text-xl text-zinc-900">
            Edit Wedding Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Couple Names
            </label>
            <input
              type="text"
              required
              minLength={FIELD_LIMITS.coupleNames.min}
              maxLength={FIELD_LIMITS.coupleNames.max}
              value={coupleNames}
              onChange={(e) => setCoupleNames(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Wedding Date
              </label>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.weddingDate.min}
                maxLength={FIELD_LIMITS.weddingDate.max}
                value={weddingDate}
                onChange={(e) => setWeddingDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Venue
              </label>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.venue.min}
                maxLength={FIELD_LIMITS.venue.max}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Welcome Message for Guests
            </label>
            <textarea
              rows={3}
              maxLength={FIELD_LIMITS.welcomeNote.max}
              value={welcomeNote}
              onChange={(e) => setWelcomeNote(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Details'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
