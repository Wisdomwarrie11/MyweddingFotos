import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
  cloudinaryStatus: CloudinaryStatus;
  onSignIn: () => Promise<void>;
  onClose: () => void;
  onUploaded: (count: number) => void;
}

export function CameraUploadModal({
  isOpen,
  initialMode,
  user,
  cloudinaryStatus,
  onSignIn,
  onClose,
  onUploaded,
}: CameraUploadModalProps) {
  const [mode, setMode] = useState<'camera' | 'upload'>(initialMode);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [showGrid, setShowGrid] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [guestName, setGuestName] = useState('');
  const [guestRelation, setGuestRelation] = useState('');
  const [moment, setMoment] = useState<WeddingMoment>('Ceremony');
  const [caption, setCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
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
        'Live camera access is unavailable in this browser. Switch to Upload Photos to choose from your device or native camera.',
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
        'Camera permission was declined or no camera was detected. You can enable camera access in browser settings or upload pictures from your device.',
      );
    }
  }, [facingMode, stopCameraStream]);

  useEffect(() => {
    if (isOpen && mode === 'camera') {
      void startCameraStream();
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, mode, startCameraStream, stopCameraStream]);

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
      setGlobalError('Please select valid image files (JPEG, PNG, HEIC, or WebP).');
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
      setGlobalError('Capture or select at least one photo to share.');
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
              Take a picture now or choose photos from your phone
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close capture studio"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 bg-zinc-50 border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setMode('camera')}
                className={`px-3.5 py-2 text-xs font-medium rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'camera'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Camera className="w-4 h-4" />
                Camera
              </button>
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`px-3.5 py-2 text-xs font-medium rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'upload'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <ImagePlus className="w-4 h-4" />
                Upload
              </button>
            </div>

            {mode === 'camera' ? (
              <div className="relative rounded-xl overflow-hidden bg-zinc-950 aspect-4/3 flex items-center justify-center">
                {cameraError ? (
                  <div className="p-6 text-center max-w-sm">
                    <Camera className="w-8 h-8 text-zinc-400 mx-auto mb-3" />
                    <p className="text-sm text-zinc-200 leading-relaxed mb-4">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setMode('upload')}
                      className="px-4 py-2 rounded-lg bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-100 transition-colors cursor-pointer"
                    >
                      Choose from Device
                    </button>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${
                        facingMode === 'user' ? '-scale-x-100' : ''
                      }`}
                    />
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
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setShowGrid((prev) => !prev)}
                        aria-label="Toggle framing grid"
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          showGrid
                            ? 'bg-white/25 text-white'
                            : 'bg-black/40 text-zinc-300 hover:text-white'
                        }`}
                      >
                        <Grid3X3 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleCapturePhoto}
                        disabled={!cameraReady}
                        aria-label="Take photo"
                        className="w-14 h-14 rounded-full bg-white border-4 border-zinc-300 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer disabled:opacity-40"
                      >
                        <span className="w-10 h-10 rounded-full bg-zinc-900/5 border border-zinc-300" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setFacingMode((prev) =>
                            prev === 'environment' ? 'user' : 'environment',
                          )
                        }
                        aria-label="Switch front or rear camera"
                        className="w-10 h-10 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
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
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Select Photos
                  </button>
                </div>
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
            )}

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
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200">
                  <p className="text-xs font-medium text-zinc-900 mb-1">
                    Sign in to share
                  </p>
                  <p className="text-xs text-zinc-600 leading-relaxed mb-3">
                    Sign in with Google so the couple sees who took each photo.
                  </p>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}

              {!cloudinaryStatus.configured && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                  Photo uploads are not enabled yet. Please ask the couple to finish photo storage setup.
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
                  How you know the couple (optional)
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
                  Moment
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
