import React, { useEffect, useState } from 'react';
import { Download, Trash2, Search, Eye, FileText } from 'lucide-react';
import {
  listLocalFiles,
  deleteLocalFile,
  triggerBrowserDownload,
  LocalStoredFile,
} from '../services/localFileStore';
import { formatBytes } from '../utils/format';
import { EmptyState } from '../components/EmptyState';

export const MyFilesPage: React.FC = () => {
  const [files, setFiles] = useState<LocalStoredFile[]>([]);
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'received' | 'sent'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size'>('date');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<LocalStoredFile | null>(null);

  const loadFiles = async () => {
    const items = await listLocalFiles();
    setFiles(items);
  };

  useEffect(() => {
    loadFiles();
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, []);

  const filtered = files
    .filter((f) => (directionFilter === 'all' ? true : f.direction === directionFilter))
    .filter((f) => f.fileName.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'name') return a.fileName.localeCompare(b.fileName);
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handlePreview = (file: LocalStoredFile) => {
    if (!file.blob) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file.blob));
    setPreviewFile(file);
  };

  const handleDelete = async (id: string) => {
    await deleteLocalFile(id);
    if (previewFile?.id === id) {
      setPreviewFile(null);
      setPreviewUrl(null);
    }
    loadFiles();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>My Files</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
          Locally received files and sent transfer records stored on this device.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="panel" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 34 }}
            placeholder="Search files..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select"
          style={{ width: 'auto' }}
          value={directionFilter}
          onChange={(e) => setDirectionFilter(e.target.value as any)}
        >
          <option value="all">All Files</option>
          <option value="received">Received</option>
          <option value="sent">Sent</option>
        </select>
        <select
          className="select"
          style={{ width: 'auto' }}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
        >
          <option value="date">Sort by Date</option>
          <option value="name">Sort by Name</option>
          <option value="size">Sort by Size</option>
        </select>
      </div>

      {previewFile && previewUrl && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Preview: {previewFile.fileName}</strong>
            <button className="btn btn-secondary" onClick={() => setPreviewFile(null)}>
              Close Preview
            </button>
          </div>
          {previewFile.mimeType.startsWith('image/') ? (
            <img src={previewUrl} alt={previewFile.fileName} style={{ maxHeight: 380, objectFit: 'contain' }} />
          ) : previewFile.mimeType.startsWith('video/') ? (
            <video src={previewUrl} controls style={{ maxHeight: 380 }} />
          ) : previewFile.mimeType.startsWith('audio/') ? (
            <audio src={previewUrl} controls />
          ) : previewFile.mimeType === 'application/pdf' ? (
            <iframe src={previewUrl} title={previewFile.fileName} style={{ height: 420, border: 'none' }} />
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Preview not available for {previewFile.mimeType}. Download to open in a native app.
            </p>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No files stored locally"
          description="Files you receive via Nearby Share or Global P2P will appear here for preview and download."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((f) => (
            <div
              key={f.id}
              className="panel"
              style={{
                padding: 14,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <FileText size={20} color="var(--brand-cyan)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{f.fileName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatBytes(f.sizeBytes)} • {f.direction.toUpperCase()} •{' '}
                    {new Date(f.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {f.blob && (
                  <>
                    <button className="btn btn-secondary" onClick={() => handlePreview(f)}>
                      <Eye size={14} /> Preview
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => triggerBrowserDownload(f.blob!, f.fileName)}
                    >
                      <Download size={14} /> Save
                    </button>
                  </>
                )}
                <button className="btn btn-danger" onClick={() => handleDelete(f.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
