import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  type CloudinarySignatureResponse,
  type CloudinaryStatus,
  type WeddingMoment,
  type WeddingPhoto,
} from '../types';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function fetchCloudinaryStatus(): Promise<CloudinaryStatus> {
  const res = await fetch('/api/cloudinary/status');
  if (!res.ok) {
    return { configured: false, cloudName: null };
  }
  return (await res.json()) as CloudinaryStatus;
}

export async function uploadImageToCloudinary(
  file: Blob,
  filename: string,
): Promise<{
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google before uploading photos.');
  }

  const idToken = await user.getIdToken();
  const signRes = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!signRes.ok) {
    const errBody = (await signRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Could not authorize photo upload.');
  }

  const signed = (await signRes.json()) as CloudinarySignatureResponse;

  const formData = new FormData();
  formData.append('file', file, filename);
  formData.append('api_key', signed.apiKey);
  formData.append('timestamp', String(signed.timestamp));
  formData.append('signature', signed.signature);
  formData.append('folder', signed.folder);
  formData.append('public_id', signed.publicId);

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload`;
  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!uploadRes.ok) {
    const errJson = (await uploadRes.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(errJson.error?.message || 'Photo upload failed.');
  }

  const uploaded = (await uploadRes.json()) as {
    secure_url: string;
    public_id: string;
    width?: number;
    height?: number;
  };

  return {
    secureUrl: uploaded.secure_url,
    publicId: uploaded.public_id,
    width: Math.max(1, Math.min(20000, Math.round(uploaded.width || 1200))),
    height: Math.max(1, Math.min(20000, Math.round(uploaded.height || 900))),
  };
}

export async function destroyCloudinaryImage(publicId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to delete photos.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/cloudinary/destroy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ publicId }),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Failed to delete photo.');
  }
}

export async function createWeddingPhotoRecord(params: {
  cloudinaryUrl: string;
  cloudinaryPublicId: string;
  guestName: string;
  guestRelation: string;
  caption: string;
  moment: WeddingMoment;
  width: number;
  height: number;
  takenVia: 'camera' | 'upload';
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required.');
  }

  const cleanGuestName =
    clampString(params.guestName, FIELD_LIMITS.guestName.max) ||
    clampString(user.displayName || 'Wedding Guest', FIELD_LIMITS.guestName.max);
  const cleanRelation = clampString(params.guestRelation, FIELD_LIMITS.guestRelation.max);
  const cleanCaption = clampString(params.caption, FIELD_LIMITS.caption.max);

  const photoRef = doc(collection(db, 'photos'));
  const path = `photos/${photoRef.id}`;

  try {
    await setDoc(photoRef, {
      weddingId: 'main-wedding',
      cloudinaryUrl: params.cloudinaryUrl.slice(0, 500),
      cloudinaryPublicId: params.cloudinaryPublicId.slice(0, 256),
      uploaderUid: user.uid,
      guestName: cleanGuestName,
      guestRelation: cleanRelation,
      caption: cleanCaption,
      moment: params.moment,
      featured: false,
      width: Math.max(1, Math.min(20000, Math.round(params.width))),
      height: Math.max(1, Math.min(20000, Math.round(params.height))),
      takenVia: params.takenVia,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await syncGuestAttendanceOnUpload({
    uid: user.uid,
    displayName: cleanGuestName,
    relation: cleanRelation,
  });

  return photoRef.id;
}

async function syncGuestAttendanceOnUpload(params: {
  uid: string;
  displayName: string;
  relation: string;
}): Promise<void> {
  const guestRef = doc(db, 'guests', params.uid);
  const path = `guests/${params.uid}`;
  try {
    const existing = await getDoc(guestRef);
    if (!existing.exists()) {
      await setDoc(guestRef, {
        uid: params.uid,
        weddingId: 'main-wedding',
        displayName: clampString(params.displayName, FIELD_LIMITS.guestName.max) || 'Wedding Guest',
        relation: clampString(params.relation, FIELD_LIMITS.guestRelation.max),
        wish: '',
        photoCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(guestRef, {
        displayName: clampString(params.displayName, FIELD_LIMITS.guestName.max) || existing.data().displayName,
        relation: clampString(params.relation, FIELD_LIMITS.guestRelation.max) || existing.data().relation,
        photoCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateWeddingPhotoRecord(
  photoId: string,
  updates: {
    guestName: string;
    guestRelation: string;
    caption: string;
    moment: WeddingMoment;
    featured?: boolean;
  },
  isAdmin: boolean,
): Promise<void> {
  const path = `photos/${photoId}`;
  const cleanGuestName = clampString(updates.guestName, FIELD_LIMITS.guestName.max) || 'Wedding Guest';
  const cleanRelation = clampString(updates.guestRelation, FIELD_LIMITS.guestRelation.max);
  const cleanCaption = clampString(updates.caption, FIELD_LIMITS.caption.max);

  const payload: Record<string, unknown> = {
    guestName: cleanGuestName,
    guestRelation: cleanRelation,
    caption: cleanCaption,
    moment: updates.moment,
    updatedAt: serverTimestamp(),
  };

  if (isAdmin && typeof updates.featured === 'boolean') {
    payload.featured = updates.featured;
  }

  try {
    await updateDoc(doc(db, 'photos', photoId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWeddingPhotoRecord(photo: WeddingPhoto): Promise<void> {
  await destroyCloudinaryImage(photo.cloudinaryPublicId);

  const path = `photos/${photo.id}`;
  try {
    await deleteDoc(doc(db, 'photos', photo.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  const user = auth.currentUser;
  if (user && photo.uploaderUid === user.uid) {
    const guestRef = doc(db, 'guests', user.uid);
    try {
      const snap = await getDoc(guestRef);
      if (snap.exists()) {
        const currentCount = Number(snap.data().photoCount || 0);
        await updateDoc(guestRef, {
          photoCount: Math.max(0, currentCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `guests/${user.uid}`);
    }
  }
}

export async function saveGuestbookWish(params: {
  displayName: string;
  relation: string;
  wish: string;
  existingPhotoCount?: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to leave a wedding note.');
  }

  const guestRef = doc(db, 'guests', user.uid);
  const path = `guests/${user.uid}`;
  const cleanName =
    clampString(params.displayName, FIELD_LIMITS.guestName.max) ||
    clampString(user.displayName || 'Wedding Guest', FIELD_LIMITS.guestName.max);
  const cleanRelation = clampString(params.relation, FIELD_LIMITS.guestRelation.max);
  const cleanWish = clampString(params.wish, FIELD_LIMITS.wish.max);

  try {
    const snap = await getDoc(guestRef);
    if (!snap.exists()) {
      await setDoc(guestRef, {
        uid: user.uid,
        weddingId: 'main-wedding',
        displayName: cleanName,
        relation: cleanRelation,
        wish: cleanWish,
        photoCount: Math.max(0, Math.min(5000, params.existingPhotoCount ?? 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(guestRef, {
        displayName: cleanName,
        relation: cleanRelation,
        wish: cleanWish,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGuestbookEntry(guestUid: string): Promise<void> {
  const path = `guests/${guestUid}`;
  try {
    await deleteDoc(doc(db, 'guests', guestUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWeddingConfig(params: {
  coupleNames: string;
  weddingDate: string;
  venue: string;
  welcomeNote: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Couple sign-in required.');
  }

  const configRef = doc(db, 'config', 'wedding');
  const path = 'config/wedding';

  const coupleNames = clampString(params.coupleNames, FIELD_LIMITS.coupleNames.max);
  const weddingDate = clampString(params.weddingDate, FIELD_LIMITS.weddingDate.max);
  const venue = clampString(params.venue, FIELD_LIMITS.venue.max);
  const welcomeNote = clampString(params.welcomeNote, FIELD_LIMITS.welcomeNote.max);

  if (coupleNames.length < FIELD_LIMITS.coupleNames.min) {
    throw new Error('Please enter the couple names.');
  }
  if (weddingDate.length < FIELD_LIMITS.weddingDate.min) {
    throw new Error('Please enter the wedding date.');
  }
  if (venue.length < FIELD_LIMITS.venue.min) {
    throw new Error('Please enter the wedding venue.');
  }

  try {
    const snap = await getDoc(configRef);
    if (!snap.exists()) {
      await setDoc(configRef, {
        coupleNames,
        weddingDate,
        venue,
        welcomeNote,
        publicTag: 'main-wedding',
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(configRef, {
        coupleNames,
        weddingDate,
        venue,
        welcomeNote,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function getOptimizedCloudinaryUrl(url: string, maxWidth = 1200): string {
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${maxWidth}/`);
}
