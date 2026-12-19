import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteCarPhotoByUrl,
  uploadCompressedCarPhoto,
} from '../lib/adminQueries';
import {
  getCarThumbnailUrl,
  MAX_CAR_PHOTOS,
  validateRawCarPhotoFile,
} from '../lib/imageCompression';

export interface CarPhotoPairUpdate {
  mainUrl: string;
  galleryUrls: string[];
}

interface AdminCarPhotoUploaderProps {
  slugHint: string;
  mainUrl: string;
  galleryUrls: string[];
  onUpdate: (updater: (prev: CarPhotoPairUpdate) => CarPhotoPairUpdate) => void;
  onBusyChange: (busy: boolean) => void;
}

interface UploadQueueItem {
  id: string;
  file: File;
  fileName: string;
  stage: 'compressing' | 'uploading' | 'error';
  percent: number;
  error?: string;
}

const formatBytes = (bytes: number): string => {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export const AdminCarPhotoUploader: React.FC<AdminCarPhotoUploaderProps> = ({
  slugHint,
  mainUrl,
  galleryUrls,
  onUpdate,
  onBusyChange,
}) => {
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastSavings, setLastSavings] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeCountRef = useRef(0);

  // Build ordered gallery list with mainUrl preserved if present outside galleryUrls
  const orderedPhotos = React.useMemo(() => {
    const clean = galleryUrls.filter(Boolean);
    if (mainUrl && !clean.includes(mainUrl)) {
      return [mainUrl, ...clean];
    }
    return clean;
  }, [galleryUrls, mainUrl]);

  const activeQueueCount = queue.filter((q) => q.stage !== 'error').length;
  const totalUsedSlots = orderedPhotos.length + activeQueueCount;
  const remainingSlots = Math.max(0, MAX_CAR_PHOTOS - totalUsedSlots);

  useEffect(() => {
    onBusyChange(activeQueueCount > 0);
  }, [activeQueueCount, onBusyChange]);

  const runUploadForItem = async (itemId: string, file: File) => {
    activeCountRef.current += 1;
    setQueue((prev) =>
      prev.map((q) =>
        q.id === itemId
          ? { ...q, stage: 'compressing', percent: 5, error: undefined }
          : q
      )
    );

    try {
      const result = await uploadCompressedCarPhoto(slugHint || 'car', file, (prog) => {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? { ...q, stage: prog.stage, percent: prog.percent }
              : q
          )
        );
      });

      onUpdate((prev) => {
        const nextGallery = prev.galleryUrls.includes(result.fullUrl)
          ? prev.galleryUrls
          : [...prev.galleryUrls, result.fullUrl];
        const nextMain = prev.mainUrl || nextGallery[0] || result.fullUrl;
        return {
          mainUrl: nextMain,
          galleryUrls: nextGallery,
        };
      });

      setLastSavings(
        `Compressed "${file.name}" (${formatBytes(result.originalBytes)} → ${formatBytes(
          result.fullBytes
        )} 1600px WebP + ${formatBytes(result.thumbBytes)} 600px thumb)`
      );

      setQueue((prev) => prev.filter((q) => q.id !== itemId));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Photo compression or upload failed.';
      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId
            ? { ...q, stage: 'error', percent: 0, error: message }
            : q
        )
      );
    } finally {
      activeCountRef.current = Math.max(0, activeCountRef.current - 1);
    }
  };

  const enqueueFiles = (rawFiles: File[]) => {
    if (rawFiles.length === 0) return;
    setNotice(null);

    const available = MAX_CAR_PHOTOS - (orderedPhotos.length + activeQueueCount);
    if (available <= 0) {
      setNotice(`Maximum ${MAX_CAR_PHOTOS} photos per car reached. Delete a photo to add more.`);
      return;
    }

    const errors: string[] = [];
    const newItems: UploadQueueItem[] = [];

    if (rawFiles.length > available) {
      errors.push(
        `Maximum ${MAX_CAR_PHOTOS} photos per car (${available} slot${
          available === 1 ? '' : 's'
        } left). Added the first ${available}.`
      );
    }

    for (const file of rawFiles) {
      const err = validateRawCarPhotoFile(file);
      if (err) {
        errors.push(err);
        continue;
      }
      if (newItems.length < available) {
        newItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          fileName: file.name,
          stage: 'compressing',
          percent: 0,
        });
      }
    }

    if (errors.length > 0) {
      setNotice(errors.join(' '));
    }
    if (newItems.length === 0) return;

    setQueue((prev) => [...prev, ...newItems]);
    for (const item of newItems) {
      void runUploadForItem(item.id, item.file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    enqueueFiles(files);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    enqueueFiles(files);
  };

  const handleRetryItem = (item: UploadQueueItem) => {
    setNotice(null);
    void runUploadForItem(item.id, item.file);
  };

  const handleDismissQueueItem = (itemId: string) => {
    setQueue((prev) => prev.filter((q) => q.id !== itemId));
  };

  const handleSetMain = (url: string) => {
    onUpdate((prev) => {
      const clean = prev.galleryUrls.filter(Boolean);
      const nextGallery = clean.includes(url) ? clean : [url, ...clean];
      return {
        mainUrl: url,
        galleryUrls: nextGallery,
      };
    });
  };

  const handleMovePhoto = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= orderedPhotos.length) return;

    onUpdate((prev) => {
      const arr = [...orderedPhotos];
      const [moved] = arr.splice(index, 1);
      arr.splice(targetIdx, 0, moved);
      return {
        mainUrl: prev.mainUrl || arr[0] || '',
        galleryUrls: arr,
      };
    });
  };

  const handleDeletePhoto = async (index: number) => {
    const removedUrl = orderedPhotos[index];
    if (!removedUrl) return;

    onUpdate((prev) => {
      const nextGallery = orderedPhotos.filter((_, idx) => idx !== index);
      const nextMain =
        prev.mainUrl === removedUrl ? nextGallery[0] || '' : prev.mainUrl;
      return {
        mainUrl: nextMain,
        galleryUrls: nextGallery,
      };
    });

    await deleteCarPhotoByUrl(removedUrl);
  };

  return (
    <div className="admin-photo-section">
      <div className="admin-photo-header">
        <div>
          <strong>
            Car Photos ({orderedPhotos.length}/{MAX_CAR_PHOTOS}) *
          </strong>
          <p className="admin-photo-tip">
            <Camera size={14} />
            <span>Add 4 to 6 clear photos per car: front, side, back, inside.</span>
          </p>
        </div>

        <label
          className={`admin-upload-btn ${remainingSlots === 0 ? 'disabled' : ''}`}
          htmlFor="admin-car-photos-input"
        >
          <Upload size={14} />
          <span>Add Photos ({remainingSlots} left)</span>
          <input
            ref={fileInputRef}
            id="admin-car-photos-input"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
            disabled={remainingSlots === 0}
            onChange={handleFileInputChange}
          />
        </label>
      </div>

      <div
        className={`admin-photo-dropzone ${dragActive ? 'drag-active' : ''} ${
          remainingSlots === 0 ? 'full' : ''
        }`}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (remainingSlots > 0) setDragActive(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (remainingSlots > 0) setDragActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragActive(false);
        }}
        onDrop={handleDrop}
        onClick={() => {
          if (remainingSlots > 0) fileInputRef.current?.click();
        }}
        role="button"
        tabIndex={0}
        aria-label="Drop car photos here or tap to select up to 6 photos"
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && remainingSlots > 0) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
      >
        <Upload size={18} />
        <div>
          <strong>
            {remainingSlots > 0
              ? 'Drag & drop photos here, or tap to pick multiple at once'
              : 'Maximum 6 photos attached — delete one to replace'}
          </strong>
          <span>
            Auto-rotated, resized (1600px full + 600px card thumbnail) &amp; WebP-compressed in
            browser • Accepts JPEG, PNG, WebP, HEIC up to 15 MB
          </span>
        </div>
      </div>

      {notice && (
        <div className="admin-alert admin-alert-error admin-photo-notice" role="alert">
          <AlertCircle size={16} />
          <span>{notice}</span>
        </div>
      )}

      {lastSavings && (
        <div className="admin-photo-savings" role="status">
          <CheckCircle2 size={15} />
          <span>{lastSavings}</span>
        </div>
      )}

      {queue.length > 0 && (
        <div className="admin-photo-queue" aria-label="Active photo uploads">
          {queue.map((item) => (
            <div
              key={item.id}
              className={`admin-queue-item ${item.stage === 'error' ? 'is-error' : ''}`}
            >
              <div className="admin-queue-top">
                <span className="admin-queue-name" title={item.fileName}>
                  {item.fileName} ({formatBytes(item.file.size)})
                </span>
                <span className="admin-queue-pct">
                  {item.stage === 'compressing'
                    ? 'Compressing…'
                    : item.stage === 'uploading'
                      ? `Uploading ${item.percent}%`
                      : 'Failed'}
                </span>
              </div>

              {item.stage !== 'error' ? (
                <div
                  className="admin-progress-track"
                  role="progressbar"
                  aria-valuenow={item.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="admin-progress-fill"
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              ) : (
                <div className="admin-queue-error-row">
                  <p className="admin-queue-error-text">{item.error}</p>
                  <div className="admin-queue-error-actions">
                    <button
                      type="button"
                      className="admin-btn-gold admin-queue-retry-btn"
                      onClick={() => handleRetryItem(item)}
                    >
                      <RefreshCw size={13} />
                      <span>Retry</span>
                    </button>
                    <button
                      type="button"
                      className="admin-btn-secondary admin-queue-dismiss-btn"
                      aria-label={`Dismiss ${item.fileName}`}
                      onClick={() => handleDismissQueueItem(item.id)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {orderedPhotos.length > 0 && (
        <div className="admin-gallery-grid admin-photo-cards-grid">
          {orderedPhotos.map((url, idx) => {
            const isMain = (mainUrl || orderedPhotos[0]) === url;
            const thumbSrc = getCarThumbnailUrl(url);
            return (
              <div
                key={`${url}-${idx}`}
                className={`admin-photo-card-tile ${isMain ? 'is-main' : ''}`}
              >
                <div className="admin-photo-tile-img-wrap">
                  <img
                    src={thumbSrc}
                    alt={`Car photo ${idx + 1}`}
                    width={600}
                    height={375}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      if (e.currentTarget.src !== url) e.currentTarget.src = url;
                    }}
                  />
                  <span className="admin-photo-order-pill">#{idx + 1}</span>
                  {isMain && (
                    <span className="admin-photo-main-pill">
                      <Star size={11} fill="#082920" /> MAIN
                    </span>
                  )}
                </div>

                <div className="admin-photo-actions-bar">
                  <button
                    type="button"
                    className={`admin-photo-action-btn ${isMain ? 'active' : ''}`}
                    disabled={isMain}
                    title={isMain ? 'Current main photo' : 'Set as main photo'}
                    onClick={() => handleSetMain(url)}
                  >
                    <Star size={13} />
                    <span>{isMain ? 'Main' : 'Set Main'}</span>
                  </button>

                  <div className="admin-photo-reorder-pair">
                    <button
                      type="button"
                      className="admin-photo-tap-btn"
                      disabled={idx === 0}
                      aria-label={`Move photo ${idx + 1} earlier`}
                      onClick={() => handleMovePhoto(idx, -1)}
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="admin-photo-tap-btn"
                      disabled={idx === orderedPhotos.length - 1}
                      aria-label={`Move photo ${idx + 1} later`}
                      onClick={() => handleMovePhoto(idx, 1)}
                    >
                      <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="admin-photo-tap-btn danger"
                      aria-label={`Delete photo ${idx + 1}`}
                      onClick={() => void handleDeletePhoto(idx)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="admin-field admin-photo-url-fallback">
        <label htmlFor="car-main-url-fallback">MAIN PHOTO URL (AUTO-FILLED ON UPLOAD)</label>
        <input
          id="car-main-url-fallback"
          type="text"
          placeholder="/images/fleet-creta.webp or uploaded URL"
          value={mainUrl}
          onChange={(e) => {
            const val = e.target.value;
            onUpdate((prev) => ({ ...prev, mainUrl: val }));
          }}
        />
      </div>
    </div>
  );
};
