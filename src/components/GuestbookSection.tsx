import React, { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { deleteGuestbookEntry, saveGuestbookWish } from '../services/weddingService';
import { FIELD_LIMITS, type WeddingGuest } from '../types';

interface GuestbookSectionProps {
  guests: WeddingGuest[];
  photoCountByUid: Record<string, number>;
  user: User | null;
  isAdmin: boolean;
  activeGuestFilter: string | null;
  onSelectGuestFilter: (uid: string | null) => void;
  onSignIn: () => Promise<void>;
  onToast: (message: string) => void;
}

export function GuestbookSection({
  guests,
  photoCountByUid,
  user,
  isAdmin,
  activeGuestFilter,
  onSelectGuestFilter,
  onSignIn,
  onToast,
}: GuestbookSectionProps) {
  const myGuestEntry = user ? guests.find((g) => g.uid === user.uid) ?? null : null;

  const [isEditingWish, setIsEditingWish] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [relation, setRelation] = useState('');
  const [wish, setWish] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (myGuestEntry) {
      setDisplayName(myGuestEntry.displayName);
      setRelation(myGuestEntry.relation);
      setWish(myGuestEntry.wish);
    } else if (user) {
      setDisplayName(user.displayName || '');
      setRelation('');
      setWish('');
    }
  }, [myGuestEntry, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      await saveGuestbookWish({
        displayName,
        relation,
        wish,
        existingPhotoCount: user ? photoCountByUid[user.uid] ?? 0 : 0,
      });
      setIsEditingWish(false);
      onToast('Your wedding note was saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your note.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (guestUid: string) => {
    setError(null);
    try {
      await deleteGuestbookEntry(guestUid);
      setConfirmDeleteUid(null);
      if (activeGuestFilter === guestUid) {
        onSelectGuestFilter(null);
      }
      onToast('Guestbook entry removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete guestbook entry.');
    }
  };

  return (
    <section
      id="celebrants"
      className="max-w-6xl mx-auto px-6 py-20 border-t border-zinc-200"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div>
          <h2 className="font-display text-3xl text-zinc-900 tracking-tight text-balance">
            Guests celebrating with us
          </h2>
          <p className="text-sm text-zinc-600 mt-1.5 max-w-lg">
            Everyone who shared photos or left a note for the couple.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => setIsEditingWish((prev) => !prev)}
              className="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {myGuestEntry ? 'Update Your Note' : 'Sign Guestbook'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Sign In to Leave a Note
            </button>
          )}
        </div>
      </div>

      {isEditingWish && user && (
        <form
          onSubmit={handleSubmit}
          className="mb-10 bg-white border border-zinc-200 rounded-2xl p-6 max-w-2xl"
        >
          <h3 className="font-display text-xl text-zinc-900 mb-4">
            Your Note
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Your Name
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.guestName.max}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Relationship or Table
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.guestRelation.max}
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
                placeholder="Friend, family, or table"
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Wishes for the Couple
            </label>
            <textarea
              rows={3}
              maxLength={FIELD_LIMITS.wish.max}
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              placeholder="Write a message for the couple..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 resize-none"
            />
          </div>
          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-4">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsEditingWish(false)}
              className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </form>
      )}

      {guests.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center">
          <p className="font-display text-xl text-zinc-900 mb-1">
            No guests listed yet
          </p>
          <p className="text-sm text-zinc-600">
            Guests appear here automatically when they upload a photo or leave a note.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {guests.map((guest) => {
            const livePhotoCount = photoCountByUid[guest.uid] ?? guest.photoCount ?? 0;
            const isSelected = activeGuestFilter === guest.uid;
            const canEditGuest = Boolean(
              user && (user.uid === guest.uid || isAdmin),
            );

            return (
              <article
                key={guest.id}
                className={`bg-white rounded-xl p-6 border transition-colors flex flex-col justify-between ${
                  isSelected ? 'border-zinc-900' : 'border-zinc-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl text-zinc-900">
                        {guest.displayName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mt-1">
                        {guest.relation && <span>{guest.relation}</span>}
                        {guest.relation && <span aria-hidden="true">·</span>}
                        <span className="font-mono tabular-nums">
                          {livePhotoCount} photo{livePhotoCount === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    {canEditGuest && (
                      <div className="flex items-center gap-1 shrink-0">
                        {user?.uid === guest.uid && (
                          <button
                            type="button"
                            onClick={() => setIsEditingWish(true)}
                            aria-label="Edit your note"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteUid((prev) =>
                              prev === guest.uid ? null : guest.uid,
                            )
                          }
                          aria-label="Remove guest entry"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {guest.wish ? (
                    <p className="text-sm text-zinc-700 leading-relaxed mt-4">
                      “{guest.wish}”
                    </p>
                  ) : (
                    <p className="text-xs text-zinc-400 mt-4">
                      Shared memories in the wedding gallery
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                  {confirmDeleteUid === guest.uid ? (
                    <div className="w-full flex items-center justify-between gap-2">
                      <span className="text-xs text-rose-700 font-medium">
                        Remove card?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(null)}
                          className="text-xs text-zinc-600 hover:text-zinc-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(guest.uid)}
                          className="px-2.5 py-1 rounded bg-rose-700 text-white text-xs font-medium cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectGuestFilter(isSelected ? null : guest.uid);
                        const galleryEl = document.getElementById('gallery');
                        if (galleryEl) {
                          galleryEl.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                      disabled={livePhotoCount === 0}
                      className="text-xs font-medium text-zinc-900 hover:underline disabled:text-zinc-400 disabled:no-underline cursor-pointer disabled:cursor-default"
                    >
                      {isSelected
                        ? 'Showing all photos'
                        : livePhotoCount > 0
                          ? `View ${livePhotoCount} photo${livePhotoCount === 1 ? '' : 's'}`
                          : 'No photos uploaded yet'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
