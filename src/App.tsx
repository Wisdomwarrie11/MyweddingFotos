import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ImagePlus,
  LogOut,
  Pencil,
  Search,
  Settings,
  Star,
  Trash2,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  deleteWeddingPhotoRecord,
  fetchCloudinaryStatus,
  getOptimizedCloudinaryUrl,
} from './services/weddingService';
import {
  DEFAULT_WEDDING_CONFIG,
  WEDDING_MOMENTS,
  type CloudinaryStatus,
  type WeddingConfig,
  type WeddingGuest,
  type WeddingMoment,
  type WeddingPhoto,
} from './types';
import { CameraUploadModal } from './components/CameraUploadModal';
import { PhotoLightboxModal } from './components/PhotoLightboxModal';
import { QrInvitationSection } from './components/QrInvitationSection';
import { GuestbookSection } from './components/GuestbookSection';
import { CoupleSettingsModal } from './components/CoupleSettingsModal';

const HERO_PORTRAIT_SRC = '/src/assets/images/wedding_couple_portrait_1796739305236.jpg';
const TABLE_DETAIL_SRC = '/src/assets/images/wedding_table_detail_1796739306085.jpg';

type GalleryFilter = 'All' | 'Featured' | WeddingMoment;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [config, setConfig] = useState<Omit<WeddingConfig, 'updatedBy' | 'updatedAt'>>(
    DEFAULT_WEDDING_CONFIG,
  );
  const [photos, setPhotos] = useState<WeddingPhoto[]>([]);
  const [guests, setGuests] = useState<WeddingGuest[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(true);
  const [cloudinaryStatus, setCloudinaryStatus] = useState<CloudinaryStatus>({
    configured: true,
    cloudName: null,
  });

  const [activeFilter, setActiveFilter] = useState<GalleryFilter>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [guestFilterUid, setGuestFilterUid] = useState<string | null>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadModalMode, setUploadModalMode] = useState<'camera' | 'upload'>('upload');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    void fetchCloudinaryStatus().then(setCloudinaryStatus);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsAdmin(
        Boolean(nextUser && nextUser.email === ADMIN_EMAIL && nextUser.emailVerified),
      );
      if (nextUser) {
        setAuthError(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;

    const configRef = doc(db, 'config', 'wedding');
    const unsubConfig = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as WeddingConfig;
          setConfig({
            coupleNames: data.coupleNames || DEFAULT_WEDDING_CONFIG.coupleNames,
            weddingDate: data.weddingDate || '',
            venue: data.venue || '',
            welcomeNote: data.welcomeNote || DEFAULT_WEDDING_CONFIG.welcomeNote,
            publicTag: 'main-wedding',
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'config/wedding');
      },
    );

    const photosQuery = query(
      collection(db, 'photos'),
      where('weddingId', '==', 'main-wedding'),
      limit(250),
    );
    const unsubPhotos = onSnapshot(
      photosQuery,
      (snapshot) => {
        const list: WeddingPhoto[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<WeddingPhoto, 'id'>),
        }));
        setPhotos(list);
        setLoadingGallery(false);
      },
      (error) => {
        setLoadingGallery(false);
        handleFirestoreError(error, OperationType.LIST, 'photos');
      },
    );

    const guestsQuery = query(
      collection(db, 'guests'),
      where('weddingId', '==', 'main-wedding'),
      limit(250),
    );
    const unsubGuests = onSnapshot(
      guestsQuery,
      (snapshot) => {
        const list: WeddingGuest[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<WeddingGuest, 'id'>),
        }));
        list.sort((a, b) => {
          const aTime = a.createdAt?.toMillis?.() ?? 0;
          const bTime = b.createdAt?.toMillis?.() ?? 0;
          return bTime - aTime;
        });
        setGuests(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'guests');
      },
    );

    return () => {
      unsubConfig();
      unsubPhotos();
      unsubGuests();
    };
  }, [authReady]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in.');
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      const rawMessage = err instanceof Error ? err.message : 'Sign-in failed.';

      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Allow popups or open this site in a full browser tab to sign in.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domain "${window.location.hostname}" is not authorized in Firebase Authentication yet.`,
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in window was closed before finishing. Try again or open in a full tab.');
      } else {
        setAuthError(code ? `${code}: ${rawMessage}` : rawMessage);
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setOnlyMine(false);
    showToast('Signed out.');
  };

  const openCaptureModal = (mode: 'camera' | 'upload') => {
    setUploadModalMode(mode);
    setUploadModalOpen(true);
  };

  const photoCountByUid = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const photo of photos) {
      counts[photo.uploaderUid] = (counts[photo.uploaderUid] || 0) + 1;
    }
    return counts;
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const result = photos.filter((photo) => {
      if (activeFilter === 'Featured' && !photo.featured) return false;
      if (
        activeFilter !== 'All' &&
        activeFilter !== 'Featured' &&
        photo.moment !== activeFilter
      ) {
        return false;
      }
      if (onlyMine && user && photo.uploaderUid !== user.uid) return false;
      if (guestFilterUid && photo.uploaderUid !== guestFilterUid) return false;
      if (term) {
        const hay = `${photo.guestName} ${photo.guestRelation} ${photo.caption} ${photo.moment}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });

    result.sort((a, b) => {
      const aMs = a.createdAt?.toMillis?.() ?? 0;
      const bMs = b.createdAt?.toMillis?.() ?? 0;
      return bMs - aMs;
    });

    return result;
  }, [photos, activeFilter, onlyMine, user, guestFilterUid, searchTerm]);

  const activeGuestName = useMemo(() => {
    if (!guestFilterUid) return null;
    const matchGuest = guests.find((g) => g.uid === guestFilterUid);
    if (matchGuest) return matchGuest.displayName;
    const matchPhoto = photos.find((p) => p.uploaderUid === guestFilterUid);
    return matchPhoto?.guestName || 'Guest';
  }, [guestFilterUid, guests, photos]);

  const handleQuickDelete = async (photo: WeddingPhoto) => {
    setDeletingPhotoId(photo.id);
    try {
      await deleteWeddingPhotoRecord(photo);
      setConfirmDeleteId(null);
      showToast('Photo deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete photo.');
    } finally {
      setDeletingPhotoId(null);
    }
  };

  const weddingSubtitle = [config.weddingDate, config.venue].filter(Boolean).join(' · ');

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
          >
            Mercy&amp;Boma&apos;027
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600">
            <a
              href="#gallery"
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Gallery
            </a>
            <a
              href="#celebrants"
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Guests
            </a>
            <a
              href="#qr-studio"
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              QR Code
            </a>
            <button
              type="button"
              onClick={() => openCaptureModal('camera')}
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Camera
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => openCaptureModal('upload')}
              className="px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add Photos
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="max-w-6xl mx-auto px-6 pt-10 pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <h1 className="font-display text-4xl sm:text-5xl text-zinc-900 tracking-tight leading-[1.1] text-balance mb-3">
                  {config.coupleNames}
                </h1>
                {weddingSubtitle && (
                  <p className="text-sm text-zinc-500 mb-5">{weddingSubtitle}</p>
                )}
                <p className="text-base text-zinc-600 leading-relaxed max-w-lg mb-8">
                  {config.welcomeNote}
                </p>

                <div className="flex flex-wrap items-center gap-3 mb-8">
                  <button
                    type="button"
                    onClick={() => openCaptureModal('camera')}
                    className="px-5 py-3 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => openCaptureModal('upload')}
                    className="px-5 py-3 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-sm font-medium hover:bg-zinc-100 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    Upload Photos
                  </button>
                </div>
              </div>

              <div className="pt-5 border-t border-zinc-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  {user ? (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
                      <span className="font-medium text-zinc-900">
                        {user.displayName || user.email}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 underline underline-offset-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign out
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-zinc-600">
                      <button
                        type="button"
                        onClick={() => void handleSignIn()}
                        className="font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-700 cursor-pointer"
                      >
                        Sign in with Google
                      </button>
                      <span>to share or manage photos</span>
                    </div>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setSettingsModalOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Edit Wedding Info
                    </button>
                  )}
                </div>

                {authError && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1.5">
                    <p>{authError}</p>
                    {typeof window !== 'undefined' && window.self !== window.top && (
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block font-medium underline"
                      >
                        Open in full browser tab
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[340px] lg:min-h-[440px] rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-200">
                {heroImgFailed ? (
                  <div className="w-full h-full flex items-center justify-center p-8 text-center bg-zinc-100">
                    <p className="font-display text-2xl text-zinc-900">
                      {config.coupleNames}
                    </p>
                  </div>
                ) : (
                  <img
                    src={HERO_PORTRAIT_SRC}
                    alt={config.coupleNames}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        <section
          id="gallery"
          className="max-w-6xl mx-auto px-6 py-14 border-t border-zinc-200"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto max-w-full">
              {(['All', 'Featured', ...WEDDING_MOMENTS] as GalleryFilter[]).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeFilter === tab
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {tab}
                  </button>
                ),
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search guest or caption..."
                  aria-label="Search wedding photos"
                  className="w-full sm:w-52 pl-8 pr-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
              </div>

              {user && (
                <button
                  type="button"
                  onClick={() => setOnlyMine((prev) => !prev)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    onlyMine
                      ? 'bg-zinc-900 border-zinc-900 text-white'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  My Photos
                </button>
              )}
            </div>
          </div>

          {guestFilterUid && (
            <div className="mb-6 flex items-center justify-between bg-white border border-zinc-200 rounded-xl px-4 py-3 text-xs">
              <span className="text-zinc-700">
                Showing photos by{' '}
                <strong className="text-zinc-900">{activeGuestName}</strong>
              </span>
              <button
                type="button"
                onClick={() => setGuestFilterUid(null)}
                className="font-medium text-zinc-900 underline underline-offset-2 cursor-pointer"
              >
                Show all
              </button>
            </div>
          )}

          {loadingGallery ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="aspect-4/3 rounded-xl bg-zinc-200/70 animate-pulse"
                />
              ))}
            </div>
          ) : filteredPhotos.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 sm:p-12 text-center">
              <h2 className="font-display text-2xl text-zinc-900 mb-2">
                {photos.length === 0
                  ? 'No photos shared yet'
                  : 'No photos match this filter'}
              </h2>
              <p className="text-sm text-zinc-600 max-w-md mx-auto mb-6">
                {photos.length === 0
                  ? 'Be the first to capture a moment with the camera or upload pictures from your phone.'
                  : 'Try switching back to All or clearing your search.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {photos.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openCaptureModal('camera')}
                      className="px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Take Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => openCaptureModal('upload')}
                      className="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs font-medium hover:bg-zinc-50 transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                      Upload Photos
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilter('All');
                      setSearchTerm('');
                      setOnlyMine(false);
                      setGuestFilterUid(null);
                    }}
                    className="px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredPhotos.map((photo, index) => {
                const canModify = Boolean(
                  user && (user.uid === photo.uploaderUid || isAdmin),
                );
                const isWideFeatured =
                  photo.featured && activeFilter === 'All' && index === 0;

                return (
                  <article
                    key={photo.id}
                    className={`group bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col ${
                      isWideFeatured ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div
                      className={`relative overflow-hidden bg-zinc-100 ${
                        isWideFeatured ? 'aspect-16/10' : 'aspect-4/3'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(index)}
                        className="w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-zinc-900"
                      >
                        <img
                          src={getOptimizedCloudinaryUrl(
                            photo.cloudinaryUrl,
                            isWideFeatured ? 1400 : 900,
                          )}
                          alt={
                            photo.caption ||
                            `Wedding photo shared by ${photo.guestName}`
                          }
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      </button>

                      {photo.featured && (
                        <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded bg-zinc-950/75 text-white text-[11px] font-medium inline-flex items-center gap-1">
                          <Star className="w-3 h-3 fill-current" />
                          Featured
                        </div>
                      )}

                      {canModify && (
                        <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => setLightboxIndex(index)}
                            aria-label="Update photo details"
                            className="w-8 h-8 rounded-lg bg-zinc-950/75 text-white flex items-center justify-center hover:bg-zinc-950 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId((prev) =>
                                prev === photo.id ? null : photo.id,
                              )
                            }
                            aria-label="Delete photo"
                            className="w-8 h-8 rounded-lg bg-zinc-950/75 text-white flex items-center justify-center hover:bg-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {confirmDeleteId === photo.id && (
                        <div className="absolute inset-0 bg-zinc-950/85 p-5 flex flex-col items-center justify-center text-center">
                          <p className="text-xs text-white font-medium mb-4 max-w-xs">
                            Delete this photo?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deletingPhotoId === photo.id}
                              className="px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs hover:bg-white/25 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleQuickDelete(photo)}
                              disabled={deletingPhotoId === photo.id}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                            >
                              {deletingPhotoId === photo.id
                                ? 'Deleting...'
                                : 'Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-1.5">
                      <p className="text-xs text-zinc-500">{photo.moment}</p>
                      <p className="font-medium text-sm text-zinc-900">
                        {photo.guestName}
                        {photo.guestRelation && (
                          <span className="font-normal text-zinc-500">
                            {' '}
                            · {photo.guestRelation}
                          </span>
                        )}
                      </p>
                      {photo.caption && (
                        <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed">
                          {photo.caption}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <GuestbookSection
          guests={guests}
          photoCountByUid={photoCountByUid}
          user={user}
          isAdmin={isAdmin}
          activeGuestFilter={guestFilterUid}
          onSelectGuestFilter={setGuestFilterUid}
          onSignIn={handleSignIn}
          onToast={showToast}
        />

        <QrInvitationSection
          coupleNames={config.coupleNames}
          weddingDate={config.weddingDate}
          venue={config.venue}
          tableImageSrc={TABLE_DETAIL_SRC}
        />
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>
            {[config.coupleNames, config.weddingDate, config.venue]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <div className="flex items-center gap-6">
            <a href="#gallery" className="hover:text-zinc-900">
              Gallery
            </a>
            <a href="#celebrants" className="hover:text-zinc-900">
              Guests
            </a>
            <a href="#qr-studio" className="hover:text-zinc-900">
              QR Code
            </a>
          </div>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-zinc-900 text-white text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}

      <CameraUploadModal
        isOpen={uploadModalOpen}
        initialMode={uploadModalMode}
        user={user}
        authError={authError}
        cloudinaryStatus={cloudinaryStatus}
        onSignIn={handleSignIn}
        onClose={() => setUploadModalOpen(false)}
        onUploaded={(count) =>
          showToast(`Uploaded ${count} photo${count === 1 ? '' : 's'}.`)
        }
      />

      {lightboxIndex !== null && (
        <PhotoLightboxModal
          photos={filteredPhotos}
          activeIndex={lightboxIndex}
          currentUid={user?.uid ?? null}
          isAdmin={isAdmin}
          onClose={() => setLightboxIndex(null)}
          onChangeIndex={setLightboxIndex}
          onToast={showToast}
        />
      )}

      <CoupleSettingsModal
        isOpen={settingsModalOpen}
        config={config}
        onClose={() => setSettingsModalOpen(false)}
        onSaved={() => showToast('Wedding details updated.')}
      />
    </div>
  );
}
