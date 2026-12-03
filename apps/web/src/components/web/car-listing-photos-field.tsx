'use client';

import { Camera, Crop, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { ImageCropDialog } from '@/components/web/image-crop-dialog';
import { LoadingSpinner } from '@/components/web/loading-states';
import { uploadImageFile } from '@/lib/api';
import { MAX_CAR_LISTING_PHOTOS, MIN_CAR_LISTING_PHOTOS } from '@/lib/car-catalog';
import { LISTING_PHOTO_ASPECT, LISTING_PHOTO_OUTPUT_WIDTH } from '@/lib/listing-photo';

type CarListingPhotosFieldProps = {
  photos: string[];
  onChange: (photos: string[]) => void;
  getToken: () => Promise<string | null>;
};

export function CarListingPhotosField({ photos, onChange, getToken }: CarListingPhotosFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const originalsRef = useRef<Map<string, File>>(new Map());
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropIndex, setCropIndex] = useState<number | null>(null);
  const [cropQueue, setCropQueue] = useState<File[]>([]);

  function beginCropFor(file: File, index: number | null) {
    setCropIndex(index);
    setCropFile(file);
  }

  function queueUploads(images: File[]) {
    if (!images.length) return;
    setCropQueue(images.slice(1));
    beginCropFor(images[0]!, null);
  }

  function stageFiles(list: FileList | null) {
    const images = Array.from(list ?? []).filter((file) => file.type.startsWith('image/'));
    if (!images.length) return;
    const slotsLeft = MAX_CAR_LISTING_PHOTOS - photos.length;
    if (slotsLeft <= 0) {
      setError(`You can upload at most ${MAX_CAR_LISTING_PHOTOS} photos.`);
      return;
    }
    const batch = images.slice(0, slotsLeft);
    if (batch.length < images.length) {
      setError(`Only ${MAX_CAR_LISTING_PHOTOS} photos allowed. Extra files were skipped.`);
    } else {
      setError(null);
    }
    queueUploads(batch);
  }

  async function uploadFramed(file: File, replaceIndex: number | null) {
    const token = await getToken();
    if (!token) {
      setError('Please sign in to upload photos.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const url = await uploadImageFile(token, file, 'rentingi/cars/listings');
      originalsRef.current.set(url, file);
      const next = photos.slice();
      if (replaceIndex != null) {
        next[replaceIndex] = url;
      } else {
        next.push(url);
      }
      onChange(next);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleCropComplete(file: File) {
    const replaceIndex = cropIndex;
    setCropFile(null);
    setCropIndex(null);
    await uploadFramed(file, replaceIndex);

    if (cropQueue.length > 0) {
      const [next, ...rest] = cropQueue;
      setCropQueue(rest);
      beginCropFor(next!, null);
    }
  }

  function handleCropCancel() {
    setCropFile(null);
    setCropIndex(null);
    if (cropQueue.length > 0) {
      const [next, ...rest] = cropQueue;
      setCropQueue(rest);
      beginCropFor(next!, null);
    }
  }

  async function startReframe(index: number) {
    const url = photos[index];
    if (!url) return;
    setError(null);
    try {
      let file = originalsRef.current.get(url) ?? null;
      if (!file) {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Could not open this photo for editing.');
        const blob = await response.blob();
        file = new File([blob], 'car-photo.jpg', { type: blob.type || 'image/jpeg' });
      }
      beginCropFor(file, index);
    } catch (cropError) {
      setError(cropError instanceof Error ? cropError.message : 'Could not open this photo for editing.');
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs font-medium text-muted-foreground">
        {photos.length} / {MAX_CAR_LISTING_PHOTOS} added. After you pick photos, you choose how each one fits the frame
        — nothing is cropped unless you choose Crop.
      </p>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="absolute h-px w-px opacity-0 pointer-events-none"
        disabled={uploading || Boolean(cropFile) || photos.length >= MAX_CAR_LISTING_PHOTOS}
        onChange={(event) => {
          stageFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <button
        type="button"
        disabled={uploading || Boolean(cropFile) || photos.length >= MAX_CAR_LISTING_PHOTOS}
        onClick={() => fileInputRef.current?.click()}
        className="flex w-full cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-neutral-400 bg-neutral-50 px-6 py-10 transition hover:border-brand hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {uploading ? (
          <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <LoadingSpinner className="h-5 w-5" />
            Uploading photos...
          </span>
        ) : (
          <>
            <Upload className="h-8 w-8 text-muted-foreground" />
            <div className="text-center">
              <p className="text-sm font-black text-foreground">Click to add photos</p>
              <p className="text-xs font-medium text-muted-foreground">
                JPG or PNG, up to {MAX_CAR_LISTING_PHOTOS}. You adjust framing before each upload.
              </p>
            </div>
          </>
        )}
      </button>

      {photos.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className="relative aspect-[4/3] overflow-hidden rounded-xl border-2 border-border bg-[#0f1413]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-full w-full object-contain" />
              <div className="absolute inset-x-0 bottom-0 flex gap-1 bg-black/75 p-1.5">
                <button
                  type="button"
                  disabled={uploading || Boolean(cropFile)}
                  onClick={() => void startReframe(index)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white px-1 py-1.5 text-[10px] font-black text-foreground"
                >
                  <Crop className="h-3 w-3" />
                  Reframe
                </button>
                <button
                  type="button"
                  onClick={() => onChange(photos.filter((_, photoIndex) => photoIndex !== index))}
                  className="rounded-lg bg-red-600 px-2 py-1.5 text-[10px] font-black text-white"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3">
          <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs font-semibold text-amber-800">
            Add at least {MIN_CAR_LISTING_PHOTOS} photo (up to {MAX_CAR_LISTING_PHOTOS}). Listings with clear photos get
            more bookings.
          </p>
        </div>
      )}

      {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}

      {cropFile ? (
        <ImageCropDialog
          file={cropFile}
          aspect={LISTING_PHOTO_ASPECT}
          title={cropIndex != null ? 'Reframe car photo' : 'Frame car photo'}
          defaultFitMode="fit"
          outputMaxWidth={LISTING_PHOTO_OUTPUT_WIDTH}
          onCancel={handleCropCancel}
          onCropped={(file) => void handleCropComplete(file)}
        />
      ) : null}
    </div>
  );
}