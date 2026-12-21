'use client';

import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  AlertCircle,
  Images,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { TripDocumentFile } from '@/types';
import { toast } from 'sonner';

interface DocumentPreviewDialogProps {
  file: TripDocumentFile | null;
  documentTitle?: string;
  onClose: () => void;
  initialMode?: 'pages' | 'pdf';
}

export function DocumentPreviewDialog({
  file,
  documentTitle,
  onClose,
  initialMode,
}: DocumentPreviewDialogProps) {
  const pageUrls = file?.page_urls ?? [];
  const hasPageImages = pageUrls.length > 0;
  const isImage = Boolean(file?.is_image || file?.mime_type?.startsWith('image/'));

  const [viewMode, setViewMode] = useState<'pages' | 'pdf'>('pages');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!file) {
      setBlobUrl(null);
      setError(null);
      setZoom(100);
      return;
    }
    if (initialMode === 'pdf') {
      setViewMode('pdf');
    } else if (initialMode === 'pages' && hasPageImages && !isImage) {
      setViewMode('pages');
    } else {
      setViewMode(hasPageImages && !isImage ? 'pages' : 'pdf');
    }
    setZoom(100);
  }, [file, hasPageImages, isImage, initialMode]);

  useEffect(() => {
    if (!file) return;
    // If Cloudinary rendered PNG pages exist and user is in 'pages' mode, no need to fetch reconstructed PDF immediately
    if (hasPageImages && !isImage && viewMode === 'pages') {
      return;
    }

    let revoked = false;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    fetch(file.download_url, {
      signal: controller.signal,
      credentials: 'omit',
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Unable to load document (HTTP ${res.status})`);
        }
        return res.blob();
      })
      .then((blob) => {
        if (revoked) return;
        const typedBlob =
          !blob.type && file.mime_type
            ? new Blob([blob], { type: file.mime_type })
            : blob;
        objectUrl = URL.createObjectURL(typedBlob);
        setBlobUrl(objectUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (revoked || err?.name === 'AbortError') return;
        setError(err?.message || 'Failed to load document preview');
        setLoading(false);
      });

    return () => {
      revoked = true;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [file, viewMode, hasPageImages, isImage, retryTick]);

  const handleDownload = async () => {
    if (!file) return;
    if (blobUrl) {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = file.original_name || 'document.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    setDownloading(true);
    try {
      const res = await fetch(file.download_url, { credentials: 'omit' });
      if (!res.ok) {
        throw new Error(`Download failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.original_name || 'document.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to download document');
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenTab = () => {
    if (!file) return;
    window.open(blobUrl || file.download_url, '_blank', 'noopener,noreferrer');
  };

  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-4xl max-h-[92vh] flex flex-col">
        <DialogHeader className="shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pr-6">
            <div className="min-w-0">
              <DialogTitle className="truncate text-base">
                {documentTitle ? `${documentTitle} — ${file?.original_name}` : file?.original_name}
              </DialogTitle>
              {file && (
                <DialogDescription className="text-xs mt-0.5">
                  {Math.max(1, Math.round(file.size_bytes / 1024))} KB
                  {file.page_count ? ` • ${file.page_count} ${file.page_count === 1 ? 'page' : 'pages'}` : ''}
                </DialogDescription>
              )}
            </div>

            {file && (
              <div className="flex flex-wrap items-center gap-1.5">
                {hasPageImages && !isImage && (
                  <div className="inline-flex rounded-lg border border-border bg-secondary/50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('pages')}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors ${
                        viewMode === 'pages'
                          ? 'bg-card text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Images className="h-3 w-3" />
                      Pages ({pageUrls.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('pdf')}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors ${
                        viewMode === 'pdf'
                          ? 'bg-card text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <FileText className="h-3 w-3" />
                      PDF
                    </button>
                  </div>
                )}

                {(isImage || (hasPageImages && viewMode === 'pages')) && (
                  <div className="inline-flex items-center gap-1 border border-border rounded-lg px-1.5 py-0.5 bg-card">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(50, z - 25))}
                      className="p-1 text-muted-foreground hover:text-foreground"
                      title="Zoom out"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-[11px] font-mono w-10 text-center">{zoom}%</span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(200, z + 25))}
                      className="p-1 text-muted-foreground hover:text-foreground"
                      title="Zoom in"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogHeader>

        {file && (
          <div className="flex-1 min-h-[320px] max-h-[68vh] overflow-auto rounded-lg border border-border bg-secondary/30 p-3">
            {hasPageImages && !isImage && viewMode === 'pages' ? (
              <div className="space-y-4 flex flex-col items-center">
                {pageUrls.map((url, idx) => (
                  <div key={url} className="w-full flex flex-col items-center space-y-1.5">
                    {pageUrls.length > 1 && (
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Page {idx + 1} of {pageUrls.length}
                      </span>
                    )}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`${file.original_name} page ${idx + 1}`}
                      style={{ width: `${zoom}%` }}
                      className="max-w-none rounded-md border border-border bg-white shadow-sm object-contain"
                    />
                  </div>
                ))}
              </div>
            ) : loading ? (
              <div className="h-[55vh] flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span>Loading document preview...</span>
              </div>
            ) : error ? (
              <div className="h-[55vh] flex flex-col items-center justify-center gap-3 text-center px-4">
                <AlertCircle className="h-8 w-8 text-destructive" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Preview unavailable</p>
                  <p className="text-xs text-muted-foreground mt-1">{error}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRetryTick((t) => t + 1)}
                  >
                    <RefreshCw className="h-3.5 w-3.5 mr-1" />
                    Retry
                  </Button>
                  <Button size="sm" onClick={handleOpenTab}>
                    <ExternalLink className="h-3.5 w-3.5 mr-1" />
                    Open Directly
                  </Button>
                </div>
              </div>
            ) : isImage ? (
              <div className="flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={blobUrl || file.download_url}
                  alt={file.original_name}
                  style={{ width: `${zoom}%` }}
                  className="max-w-none rounded-lg object-contain shadow-sm"
                />
              </div>
            ) : (
              <iframe
                src={blobUrl || file.download_url}
                className="w-full h-[62vh] rounded-lg border border-border bg-white"
                title={file.original_name}
              />
            )}
          </div>
        )}

        <DialogFooter className="shrink-0 gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button type="button" variant="outline" onClick={handleOpenTab}>
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Open in New Tab
          </Button>
          <Button type="button" onClick={handleDownload} disabled={downloading}>
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 mr-1.5" />
            )}
            Download File
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
