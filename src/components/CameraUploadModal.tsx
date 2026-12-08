import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Grid3X3,
  ImagePlus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createWeddingPhotoRecord,
  uploadImageToCloudinary,
} from '../services/weddingService';
import {
  FIELD_LIMITS,
  WEDDING_MOMENTS,
  type CloudinaryStatus,
  type WeddingMoment,
} from '../types';

interface QueuedPhoto {
  id: string;
  blob: Blob;
  previewUrl: string;
  filename: string;
  takenVia: 'camera' | 'upload';
  status: 'queued' | 'uploading' | 'done' | 'error';
  errorMessage?: string;
}

interface CameraUploadModalProps {
  isOpen: boolean;
  initialMode: 'camera' | 'upload';
  user: User | null;
  authError: string | null;
  cloudinaryStatus: CloudinaryStatus;
  onSignIn: () => Promise<void>;
  onClose: () => void;
  onUploaded: (count: number) => void;
}

export function CameraUploadModal({
  isOpen,
  initialMode,
  user,
  authError,
  cloudinaryStatus,
  onSignIn,
  onClose,
  onUploaded,
}: CameraUploadModalProps) {
  const [step, setStep] = useState<'camera' | 'details'>(
    initialMode === 'camera' ? 'camera' : 'details',
  );
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [showGrid, setShowGrid] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [flashEffect, setFlashEffect] = useState(false);

  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [guestName, setGuestName] = useState('');
  const [guestRelation, setGuestRelation] = useState('');
  const [moment, setMoment] = useState<WeddingMoment>('Church');
  const [caption, setCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(initialMode === 'camera' ? 'camera' : 'details');
      setGlobalError(null);
      if (user?.displayName && !guestName) {
        setGuestName(user.displayName);
      }
    }
  }, [isOpen, initialMode, user, guestName]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startCameraStream = useCallback(async () => {
    stopCameraStream();
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera access is not supported in this browser. You can still upload photos from your device.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch {
      setCameraError(
        'Camera permission was declined or no camera was detected. Allow camera access in your browser or upload photos from your device.',
      );
    }
  }, [facingMode, stopCameraStream]);

  useEffect(() => {
    if (isOpen && step === 'camera') {
      void startCameraStream();
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, step, startCameraStream, stopCameraStream]);

  useEffect(() => {
    return () => {
      queue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isUploading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isUploading, onClose]);

  if (!isOpen) return null;

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    setFlashEffect(true);
    window.setTimeout(() => setFlashEffect(false), 140);

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setQueue((prev) => [
          ...prev,
          {
            id,
            blob,
            previewUrl,
            filename: `wedding-camera-${Date.now()}.jpg`,
            takenVia: 'camera',
            status: 'queued',
          },
        ]);
      },
      'image/jpeg',
      0.92,
    );
  };

  const addFilesToQueue = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (imageFiles.length === 0) {
      setGlobalError('Please select valid image files.');
      return;
    }

    setGlobalError(null);
    const additions: QueuedPhoto[] = imageFiles.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      blob: file,
      previewUrl: URL.createObjectURL(file),
      filename: file.name,
      takenVia: 'upload',
      status: 'queued',
    }));

    setQueue((prev) => [...prev, ...additions]);
  };

  const removeQueuedPhoto = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleUploadAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);

    if (!user) {
      setGlobalError('Please sign in with Google first so the couple knows who shared these photos.');
      return;
    }

    if (!cloudinaryStatus.configured) {
      setGlobalError('Photo uploads are not enabled yet. Please ask the couple to finish setup.');
      return;
    }

    const pendingItems = queue.filter((item) => item.status !== 'done');
    if (pendingItems.length === 0) {
      setGlobalError('Take or select at least one photo to share.');
      return;
    }

    if (!guestName.trim()) {
      setGlobalError('Please enter your name so the couple knows who took these pictures.');
      return;
    }

    setIsUploading(true);
    let successCount = 0;

    for (const item of pendingItems) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'uploading', errorMessage: undefined } : q,
        ),
      );

      try {
        const uploaded = await uploadImageToCloudinary(item.blob, item.filename);
        await createWeddingPhotoRecord({
          cloudinaryUrl: uploaded.secureUrl,
          cloudinaryPublicId: uploaded.publicId,
          guestName,
          guestRelation,
          caption,
          moment,
          width: uploaded.width,
          height: uploaded.height,
          takenVia: item.takenVia,
        });

        successCount += 1;
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'done' } : q)),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'error', errorMessage: message } : q,
          ),
        );
      }
    }

    setIsUploading(false);

    if (successCount > 0 && successCount === pendingItems.length) {
      queue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setQueue([]);
      setCaption('');
      onUploaded(successCount);
      onClose();
    } else if (successCount > 0) {
      onUploaded(successCount);
      setGlobalError('Some photos were shared, while others need another try.');
    } else {
      setGlobalError('Photos could not be uploaded. Check the error message on each item.');
    }
  };

  if (step === 'camera') {
    return (
      <div
        className="fixed inset-0 z-50 bg-black w-screen h-dvh flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Full screen wedding camera"
      >
        {cameraError ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-zinc-950">
            <Camera className="w-10 h-10 text-zinc-400 mb-4" />
            <p className="text-sm text-zinc-200 max-w-sm leading-relaxed mb-6">
              {cameraError}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-200 text-xs font-medium hover:bg-zinc-900 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => setStep('details')}
                className="px-4 py-2.5 rounded-lg bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-100 cursor-pointer"
              >
                Upload from Phone
              </button>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              }`}
            />

            {flashEffect && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-white/75 transition-opacity"
              />
            )}

            {showGrid && cameraReady && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
              >
                <div className="border-r border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-b border-white/20" />
                <div className="border-r border-white/20" />
                <div className="border-r border-white/20" />
                <div />
              </div>
            )}

            {/* Top Floating Controls */}
            <div className="relative z-10 flex items-center justify-between px-4 sm:px-6 pt-4 pb-8 bg-gradient-to-b from-black/70 via-black/30 to-transparent">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close camera"
                  className="w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="px-3.5 py-2.5 rounded-full bg-black/45 text-white text-xs font-medium hover:bg-black/70 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  Upload File
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGrid((prev) => !prev)}
                  aria-label="Toggle framing grid"
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showGrid
                      ? 'bg-white/25 text-white'
                      : 'bg-black/45 text-zinc-300 hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) =>
                      prev === 'environment' ? 'user' : 'environment',
                    )
                  }
                  aria-label="Switch front or rear camera"
                  className="w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Bottom Floating Tray & Shutter */}
            <div className="relative z-10 mt-auto px-4 sm:px-8 pt-10 pb-8 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex flex-col gap-5">
              {queue.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-2xl mx-auto w-full justify-center">
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className="relative w-14 h-14 rounded-lg overflow-hidden border border-white/40 shrink-0"
                    >
                      <img
                        src={item.previewUrl}
                        alt="Captured shot"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeQueuedPhoto(item.id)}
                        aria-label="Remove shot"
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between max-w-md mx-auto w-full">
                <div className="w-28 flex justify-start">
                  {queue.length > 0 && (
                    <span className="text-xs font-medium text-white/90 font-mono tabular-nums">
                      {queue.length} taken
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  disabled={!cameraReady}
                  aria-label="Take photo"
                  className="w-20 h-20 rounded-full bg-white border-4 border-white/40 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer disabled:opacity-40 shrink-0"
                >
                  <span className="w-15 h-15 rounded-full border-2 border-zinc-300" />
                </button>

                <div className="w-28 flex justify-end">
                  {queue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStep('details')}
                      className="px-4 py-2.5 rounded-full bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-modal-title"
    >
      <div className="bg-white border border-zinc-200 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2 id="capture-modal-title" className="font-display text-xl text-zinc-900">
              Share Photos
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Choose photos from your phone or switch to full-screen camera
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close upload modal"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 bg-zinc-50 border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep('camera')}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Open Full-Screen Camera
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                addFilesToQueue(e.dataTransfer.files);
              }}
              className={`rounded-xl border-2 border-dashed aspect-4/3 flex flex-col items-center justify-center p-6 text-center transition-colors ${
                isDragging
                  ? 'border-zinc-900 bg-zinc-100'
                  : 'border-zinc-300 bg-white'
              }`}
            >
              <Upload className="w-8 h-8 text-zinc-500 mb-3" />
              <p className="font-display text-lg text-zinc-900 mb-1">
                Drop your photos here
              </p>
              <p className="text-xs text-zinc-500 max-w-xs mb-5">
                Select as many pictures as you took during the celebration.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Select Photos
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFilesToQueue(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {queue.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-zinc-700">
                    Selected ({queue.length})
                  </span>
                  {!isUploading && (
                    <button
                      type="button"
                      onClick={() => {
                        queue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
                        setQueue([]);
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-36 overflow-y-auto pr-1">
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className="relative aspect-square rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100 group"
                    >
                      <img
                        src={item.previewUrl}
                        alt="Queued wedding shot"
                        className="w-full h-full object-cover"
                      />
                      {item.status === 'uploading' && (
                        <div className="absolute inset-0 bg-zinc-950/60 flex items-center justify-center">
                          <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        </div>
                      )}
                      {item.status === 'done' && (
                        <div className="absolute inset-0 bg-emerald-900/60 flex items-center justify-center text-white">
                          <Check className="w-4 h-4" />
                        </div>
                      )}
                      {item.status === 'error' && (
                        <div
                          title={item.errorMessage}
                          className="absolute inset-0 bg-rose-900/75 flex items-center justify-center text-white text-[10px] font-medium px-1 text-center"
                        >
                          Retry
                        </div>
                      )}
                      {!isUploading && item.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => removeQueuedPhoto(item.id)}
                          aria-label="Remove photo from queue"
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-zinc-950/70 text-white flex items-center justify-center opacity-90 hover:bg-zinc-950 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleUploadAll}
            className="lg:col-span-5 p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              {!user && (
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2.5">
                  <p className="text-xs font-medium text-zinc-900">
                    Sign in to share
                  </p>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    Sign in with Google so the couple sees who took each photo.
                  </p>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                  {authError && (
                    <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5 space-y-1.5">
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
              )}

              {!cloudinaryStatus.configured && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                  Photo uploads are not enabled yet. Please ask the couple to finish setup.
                </div>
              )}

              <div>
                <label
                  htmlFor="guest-name"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Your Name
                </label>
                <input
                  id="guest-name"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.guestName.max}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div>
                <label
                  htmlFor="guest-relation"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  How you know Mercy & Boma (optional)
                </label>
                <input
                  id="guest-relation"
                  type="text"
                  maxLength={FIELD_LIMITS.guestRelation.max}
                  value={guestRelation}
                  onChange={(e) => setGuestRelation(e.target.value)}
                  placeholder="Friend, family, or table"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div>
                <label
                  htmlFor="photo-moment"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="photo-moment"
                  value={moment}
                  onChange={(e) => setMoment(e.target.value as WeddingMoment)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 bg-white focus:outline-none focus:border-zinc-900"
                >
                  {WEDDING_MOMENTS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="photo-caption"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Caption (optional)
                </label>
                <textarea
                  id="photo-caption"
                  rows={3}
                  maxLength={FIELD_LIMITS.caption.max}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a note about this moment..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 resize-none"
                />
              </div>

              {globalError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {globalError}
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-zinc-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="px-4 py-2.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUploading || queue.length === 0 || !user || !cloudinaryStatus.configured}
                className="px-5 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isUploading
                  ? 'Uploading...'
                  : `Upload ${queue.length > 0 ? `${queue.length} ` : ''}Photo${queue.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
