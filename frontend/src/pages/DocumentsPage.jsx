import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload,
  FolderOpen,
  Search,
  FileText,
  X,
  Trash2,
  Eye,
  AlertCircle,
  CheckCircle2,
  Clock,
  Globe,
  RefreshCw,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Skeleton from '../components/common/Skeleton';
import EmptyState from '../components/common/EmptyState';
import { DOCUMENT_CATEGORIES, MAX_UPLOAD_SIZE_BYTES, MAX_UPLOAD_SIZE_MB } from '../utils/constants';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { documentsApi } from '../services/api';

const CATEGORY_LABELS = {
  SYLLABUS: 'Syllabus',
  TIMETABLE: 'Timetable',
  REGULATIONS: 'Regulations',
  PLACEMENT: 'Placement',
  CIRCULARS: 'Circulars',
  ACADEMIC_MATERIALS: 'Academic Materials',
  OTHER: 'Other',
};

const statusConfig = {
  COMPLETED: { tone: 'emerald', label: 'Ready', icon: CheckCircle2 },
  PROCESSING: { tone: 'violet', label: 'Processing', icon: Clock },
  PENDING: { tone: 'amber', label: 'Pending', icon: Clock },
  FAILED: { tone: 'rose', label: 'Failed', icon: AlertCircle },
};

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function DocumentsPage() {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadCategory, setUploadCategory] = useState(DOCUMENT_CATEGORIES[0]);
  const [isCollegeWide, setIsCollegeWide] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailDoc, setDetailDoc] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeCategory !== 'All') params.category = activeCategory;
      if (searchQuery.trim()) params.search = searchQuery.trim();
      const data = await documentsApi.list(params);
      setDocuments(data.documents || []);
    } catch (err) {
      toast.error(err.userMessage || 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, searchQuery, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDocuments();
    }, searchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [fetchDocuments, searchQuery]);

  const validateAndSelectFile = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Only PDF documents (.pdf) are allowed.', 'Invalid File Type');
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      toast.error(`File exceeds the ${MAX_UPLOAD_SIZE_MB} MB upload limit.`, 'File Too Large');
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    validateAndSelectFile(e.dataTransfer.files?.[0]);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select a PDF file first.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const data = await documentsApi.upload({
        file: selectedFile,
        category: uploadCategory,
        isCollegeWide: isAdmin && isCollegeWide,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(pct);
          }
        },
      });
      toast.success(data.message || 'PDF uploaded and processed.', 'Upload Complete');
      setSelectedFile(null);
      setIsCollegeWide(false);
      setUploadProgress(0);
      setUploadModalOpen(false);
      fetchDocuments();
    } catch (err) {
      toast.error(err.userMessage || 'Upload failed.');
      // Refresh list in case a FAILED record was saved with a processing error
      if (err.response?.status === 422) {
        fetchDocuments();
        setUploadModalOpen(false);
        setSelectedFile(null);
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleInspect = async (docId) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailDoc(null);
    try {
      const data = await documentsApi.getById(docId);
      setDetailDoc(data.document);
    } catch (err) {
      toast.error(err.userMessage || 'Unable to fetch document details.');
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDelete = async (doc) => {
    const confirmed = window.confirm(
      `Delete "${doc.originalFileName}"? This will also delete all extracted chunks.`
    );
    if (!confirmed) return;

    setDeletingId(doc.id);
    try {
      const data = await documentsApi.remove(doc.id);
      toast.success(data.message || 'Document deleted.');
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
    } catch (err) {
      toast.error(err.userMessage || 'Failed to delete document.');
    } finally {
      setDeletingId(null);
    }
  };

  const canDelete = (doc) => {
    if (isAdmin) return doc.userId === user?.id || doc.isCollegeWide;
    return doc.userId === user?.id && !doc.isCollegeWide;
  };

  return (
    <DashboardLayout
      title="Document Management"
      subtitle="Upload, categorize, and inspect college PDFs indexed into chunks"
    >
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search documents by filename..."
            className="input-field pl-10"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={fetchDocuments} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setUploadModalOpen(true)}>
            <Upload className="h-4 w-4" />
            Upload PDF
          </Button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="mt-4 flex flex-wrap gap-2">
        {['All', ...DOCUMENT_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              activeCategory === cat
                ? 'border-violet-600 bg-violet-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Document Table */}
      <Card className="mt-6 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-navy-800 dark:bg-navy-950/60 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3.5">Document</th>
                <th className="px-6 py-3.5">Category</th>
                <th className="px-6 py-3.5">Pages / Chunks</th>
                <th className="px-6 py-3.5">Upload Date</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-navy-800">
              {loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-48" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-24" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-24" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="ml-auto h-8 w-20" /></td>
                  </tr>
                ))
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6">
                    <EmptyState
                      icon={FolderOpen}
                      title={`No ${activeCategory === 'All' ? '' : `${activeCategory} `}documents found`}
                      description="Upload a college PDF (syllabus, timetable, regulations, placement criteria, or circular) to extract text and create page-tracked chunks."
                      action={
                        <Button variant="secondary" size="sm" onClick={() => setUploadModalOpen(true)}>
                          <Upload className="h-3.5 w-3.5" />
                          Upload your first PDF
                        </Button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                documents.map((doc) => {
                  const st = statusConfig[doc.processingStatus] || statusConfig.PENDING;
                  const StatusIcon = st.icon;
                  return (
                    <tr
                      key={doc.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-navy-800/40"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[260px] truncate font-medium text-navy-900 dark:text-white">
                              {doc.originalFileName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span>{formatBytes(doc.fileSize)}</span>
                              {doc.isCollegeWide && (
                                <span className="inline-flex items-center gap-1 font-medium text-violet-600 dark:text-violet-400">
                                  <Globe className="h-3 w-3" />
                                  College-wide
                                </span>
                              )}
                            </div>
                            {doc.processingError && (
                              <p className="mt-1 max-w-[300px] text-[11px] text-rose-600 dark:text-rose-400">
                                {doc.processingError}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Badge tone="navy">{CATEGORY_LABELS[doc.category] || doc.category}</Badge>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {doc.pageCount ?? '—'} p / {doc.chunkCount} ch
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="px-6 py-4">
                        <Badge tone={st.tone}>
                          <StatusIcon className="h-3 w-3" />
                          {st.label}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInspect(doc.id)}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-violet-600 dark:text-slate-400 dark:hover:bg-navy-800 dark:hover:text-violet-400"
                            title="Inspect extracted chunks"
                            aria-label="Inspect document"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canDelete(doc) && (
                            <button
                              type="button"
                              disabled={deletingId === doc.id}
                              onClick={() => handleDelete(doc)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                              title="Delete document"
                              aria-label="Delete document"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Upload Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => !uploading && setUploadModalOpen(false)}
        title="Upload College PDF"
        subtitle={`PDF only, max ${MAX_UPLOAD_SIZE_MB} MB. Validated by MIME type and %PDF- signature.`}
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label htmlFor="upload-category" className="label-text">
              Document Category
            </label>
            <select
              id="upload-category"
              value={uploadCategory}
              disabled={uploading}
              onChange={(e) => setUploadCategory(e.target.value)}
              className="input-field"
            >
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {isAdmin && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-navy-900 dark:border-navy-700 dark:bg-navy-950/60 dark:text-slate-200">
              <input
                type="checkbox"
                checked={isCollegeWide}
                disabled={uploading}
                onChange={(e) => setIsCollegeWide(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              />
              Publish as college-wide document (visible to all students)
            </label>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragActive
                ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30'
                : 'border-slate-300 hover:border-violet-400 hover:bg-slate-50 dark:border-navy-700 dark:hover:bg-navy-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
            />
            <Upload className="h-8 w-8 text-violet-600 dark:text-violet-400" />
            <p className="mt-3 text-sm font-semibold text-navy-900 dark:text-white">
              Click to browse or drag &amp; drop a PDF
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Maximum file size: {MAX_UPLOAD_SIZE_MB} MB
            </p>
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-navy-700 dark:bg-navy-950/60">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-navy-900 dark:text-white">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatBytes(selectedFile.size)} &middot; {uploadCategory}
                  </p>
                </div>
              </div>
              {!uploading && (
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-navy-900 dark:hover:bg-navy-800 dark:hover:text-white"
                  aria-label="Remove selected file"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {uploading && (
            <div>
              <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500">
                <span>{uploadProgress < 100 ? 'Uploading PDF...' : 'Extracting text & chunking...'}</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800">
                <div
                  className="h-full rounded-full bg-violet-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setUploadModalOpen(false)} disabled={uploading}>
              Cancel
            </Button>
            <Button type="submit" isLoading={uploading} disabled={!selectedFile}>
              {uploading ? 'Processing...' : 'Upload & Process'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Detail / Chunks Inspector Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={detailDoc?.originalFileName || 'Document Details'}
        subtitle={
          detailDoc
            ? `${CATEGORY_LABELS[detailDoc.category] || detailDoc.category} · ${detailDoc.pageCount ?? 0} page(s) · ${detailDoc.chunkCount} chunk(s)`
            : 'Loading document metadata...'
        }
        size="lg"
      >
        {detailLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : detailDoc ? (
          <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            {detailDoc.processingError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                <strong>Processing Error:</strong> {detailDoc.processingError}
              </div>
            )}

            {detailDoc.chunks?.length > 0 ? (
              detailDoc.chunks.map((chunk) => (
                <div
                  key={chunk.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-navy-800 dark:bg-navy-950/60"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <Badge tone="violet">Page {chunk.pageNumber}</Badge>
                    <span className="font-mono text-slate-400">
                      Chunk #{chunk.chunkIndex} &middot; ~{chunk.tokenCount || 0} tokens
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {chunk.chunkText}
                  </p>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-xs text-slate-500">
                No extracted chunks available for this document.
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </DashboardLayout>
  );
}
