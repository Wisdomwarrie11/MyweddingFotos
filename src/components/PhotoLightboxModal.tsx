import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteWeddingPhotoRecord,
  getOptimizedCloudinaryUrl,
  updateWeddingPhotoRecord,
} from '../services/weddingService';
import {
  FIELD_LIMITS,
  WEDDING_MOMENTS,
  type WeddingMoment,
  type WeddingPhoto,
} from '../types';

interface PhotoLightboxModalProps {
  photos: WeddingPhoto[];
  activeIndex: number;
  currentUid: string | null;
  isAdmin: boolean;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  onToast: (message: string) => void;
}

export function PhotoLightboxModal({
  photos,
  activeIndex,
  currentUid,
  isAdmin,
  onClose,
  onChangeIndex,
  onToast,
}: PhotoLightboxModalProps) {
  const photo = photos[activeIndex] ?? null;

  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestRelation, setGuestRelation] = useState('');
  const [caption, setCaption] = useState('');
  const [moment, setMoment] = useState<WeddingMoment>('Ceremony');
  const [featured, setFeatured] = useState(false);

  useEffect(() => {
    if (!photo) return;
    setIsEditing(false);
    setConfirmDelete(false);
    setErrorMessage(null);
    setGuestName(photo.guestName);
    setGuestRelation(photo.guestRelation);
    setCaption(photo.caption);
    setMoment(photo.moment);
    setFeatured(photo.featured);
  }, [photo]);

  useEffect(() => {
    if (!photo) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && !isEditing && activeIndex > 0) {
        onChangeIndex(activeIndex - 1);
      } else if (
        e.key === 'ArrowRight' &&
        !isEditing &&
        activeIndex < photos.length - 1
      ) {
        onChangeIndex(activeIndex + 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [photo, activeIndex, photos.length, isEditing, onClose, onChangeIndex]);

  if (!photo) return null;

  const canModify = Boolean(currentUid && (currentUid === photo.uploaderUid || isAdmin));

  const formattedDate = photo.createdAt
    ? photo.createdAt.toDate().toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Just now';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);
    try {
      await updateWeddingPhotoRecord(
        photo.id,
        {
          guestName,
          guestRelation,
          caption,
          moment,
          featured,
        },
        isAdmin,
      );
      setIsEditing(false);
      onToast('Photo updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update photo.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleFeatured = async () => {
    if (!isAdmin) return;
    setErrorMessage(null);
    setIsSaving(true);
    try {
      await updateWeddingPhotoRecord(
        photo.id,
        {
          guestName: photo.guestName,
          guestRelation: photo.guestRelation,
          caption: photo.caption,
          moment: photo.moment,
          featured: !photo.featured,
        },
        true,
      );
      onToast(!photo.featured ? 'Marked as featured.' : 'Removed from featured.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not update photo.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setErrorMessage(null);
    setIsDeleting(true);
    try {
      await deleteWeddingPhotoRecord(photo);
      onToast('Photo deleted.');
      if (photos.length <= 1) {
        onClose();
      } else if (activeIndex >= photos.length - 1) {
        onChangeIndex(Math.max(0, activeIndex - 1));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete photo.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/90 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Wedding photo viewer"
    >
      <div className="bg-white rounded-2xl overflow-hidden w-full max-w-6xl max-h-[92vh] grid grid-cols-1 lg:grid-cols-12 shadow-2xl">
        <div className="lg:col-span-8 bg-zinc-950 relative flex items-center justify-center min-h-[320px] max-h-[60vh] lg:max-h-[92vh]">
          <img
            src={getOptimizedCloudinaryUrl(photo.cloudinaryUrl, 1600)}
            alt={photo.caption || `Wedding photo by ${photo.guestName}`}
            referrerPolicy="no-referrer"
            className="max-h-full max-w-full object-contain"
          />

          {activeIndex > 0 && (
            <button
              type="button"
              onClick={() => onChangeIndex(activeIndex - 1)}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {activeIndex < photos.length - 1 && (
            <button
              type="button"
              onClick={() => onChangeIndex(activeIndex + 1)}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="lg:col-span-4 p-6 flex flex-col justify-between overflow-y-auto bg-white">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200">
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {activeIndex + 1} / {photos.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close photo viewer"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isEditing ? (
              <form onSubmit={handleSave} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Guest Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.guestName.max}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Relationship or Table
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.guestRelation.max}
                    value={guestRelation}
                    onChange={(e) => setGuestRelation(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Moment
                  </label>
                  <select
                    value={moment}
                    onChange={(e) => setMoment(e.target.value as WeddingMoment)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-900 bg-white focus:outline-none focus:border-zinc-900"
                  >
                    {WEDDING_MOMENTS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Caption
                  </label>
                  <textarea
                    rows={3}
                    maxLength={FIELD_LIMITS.caption.max}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 resize-none"
                  />
                </div>
                {isAdmin && (
                  <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="rounded border-zinc-300"
                    />
                    Feature this photo
                  </label>
                )}

                {errorMessage && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {errorMessage}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    disabled={isSaving}
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-5">
                <div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
                    <span>{photo.moment}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formattedDate}</span>
                  </div>
                  <h3 className="font-display text-2xl text-zinc-900">
                    {photo.guestName}
                  </h3>
                  {photo.guestRelation && (
                    <p className="text-sm text-zinc-500 mt-0.5">
                      {photo.guestRelation}
                    </p>
                  )}
                </div>

                {photo.caption && (
                  <p className="text-sm text-zinc-700 leading-relaxed pt-4 border-t border-zinc-100">
                    {photo.caption}
                  </p>
                )}

                {errorMessage && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {errorMessage}
                  </p>
                )}
              </div>
            )}
          </div>

          {!isEditing && (
            <div className="pt-5 mt-6 border-t border-zinc-200 space-y-3">
              {confirmDelete ? (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-3">
                  <p className="text-xs text-rose-900 font-medium">
                    Delete this photo from the wedding album?
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={isDeleting}
                      className="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={isDeleting}
                      className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-medium hover:bg-rose-800 cursor-pointer disabled:opacity-50"
                    >
                      {isDeleting ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={photo.cloudinaryUrl}
                    download={`wedding-${photo.id}.jpg`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleToggleFeatured()}
                      disabled={isSaving}
                      className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        photo.featured
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      {photo.featured ? 'Featured' : 'Feature'}
                    </button>
                  )}

                  {canModify && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Update
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="px-3.5 py-2 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
