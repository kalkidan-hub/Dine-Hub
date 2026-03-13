import { useRef, useState } from 'react';
import { imageUrl } from '../../api/client';

interface Props {
  current: string | null;
  onUpload: (file: File) => Promise<void>;
  onDelete: () => Promise<void>;
  label?: string;
}

export function ImageUpload({ current, onUpload, onDelete, label = 'Image' }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);

  const currentUrl = imageUrl(current);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be under 5 MB');
      return;
    }

    setError('');
    setBusy(true);
    setPreview(URL.createObjectURL(file));
    try {
      await onUpload(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Remove this image?')) return;
    setError('');
    setBusy(true);
    try {
      await onDelete();
      setPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const displayUrl = preview || currentUrl;

  return (
    <div className="form-group">
      <label>{label}</label>
      {displayUrl && (
        <div className="img-preview-wrapper">
          <img src={displayUrl} alt="" className="img-preview" />
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          {busy ? 'Uploading...' : current ? 'Change image' : 'Upload image'}
        </button>
        {current && (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={handleDelete}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
