'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Copy,
  Flag,
  Globe2,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  MessageSquare,
  MoreHorizontal,
  Search,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { CommunityStoryItem, StoryCategory, StoryCommentItem } from '@/lib/types';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { ApiClientError, bffFetch, uploadImageViaBff } from '@/lib/bff-client';
import { normalizeMediaUrl } from '@/lib/slug';
import { HeartBurst } from '@/components/kost/HeartBurst';
import { ConfirmModal } from '@/components/ui/Modal';

const CATEGORY_OPTIONS: { key: StoryCategory; label: string }[] = [
  { key: 'SEHARI_HARI', label: 'Sehari-hari' },
  { key: 'INFO_SEKITAR', label: 'Info Sekitar' },
  { key: 'TIPS_KOST', label: 'Tips Kost' },
  { key: 'CURHAT', label: 'Curhat Kost' },
];

const AREA_PRESETS = ['Panam', 'Marpoyan', 'Rumbai', 'Bukit Raya', 'Sukajadi', 'Tenayan Raya'];

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Baru saja';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} hari lalu`;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function categoryLabel(cat: StoryCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.key === cat)?.label || 'Sehari-hari';
}

function initialsOf(name?: string | null): string {
  const clean = (name || 'P').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function formatLikeSummary(likedByMe: boolean, likesCount: number): string {
  if (likesCount <= 0) return '';
  if (likedByMe) {
    return likesCount === 1 ? 'Kamu menyukai ini' : `Kamu dan ${likesCount - 1} lainnya`;
  }
  return `${likesCount} orang menyukai`;
}

export function StoryFeedSection({ mode = 'home' }: { mode?: 'home' | 'full' }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [stories, setStories] = useState<CommunityStoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);

  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterArea, setFilterArea] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Composer state (FB-style expandable composer)
  const [composerFocused, setComposerFocused] = useState(mode === 'full');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<StoryCategory>('SEHARI_HARI');
  const [areaTag, setAreaTag] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [posting, setPosting] = useState(false);
  const [freshPostId, setFreshPostId] = useState<number | null>(null);

  // Per-card UI state: burst animations, expanded text, menu dropdown, photo lightbox
  const [burstKeys, setBurstKeys] = useState<Record<number, number>>({});
  const [expandedTextIds, setExpandedTextIds] = useState<Record<number, boolean>>({});
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption: string } | null>(null);

  // Comments state keyed by storyId
  const [openCommentsId, setOpenCommentsId] = useState<number | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<number, StoryCommentItem[]>>({});
  const [loadingCommentsId, setLoadingCommentsId] = useState<number | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [sendingCommentId, setSendingCommentId] = useState<number | null>(null);

  // Delete / Report state
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reportTargetId, setReportTargetId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const pageSize = mode === 'home' ? 4 : 10;

  const loadStories = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        params.set('page', String(targetPage));
        params.set('page_size', String(pageSize));
        if (filterCategory !== 'ALL') params.set('category', filterCategory);
        if (filterArea.trim()) params.set('area_tag', filterArea.trim());
        if (searchQuery.trim()) params.set('q', searchQuery.trim());

        const res = await bffFetch<{
          data: CommunityStoryItem[];
          pagination?: { has_next?: boolean };
        }>(`/api/bff/api/v1/stories?${params.toString()}`, { cache: 'no-store' });

        const list = Array.isArray(res.data) ? res.data : [];
        setStories((prev) => (append ? [...prev, ...list] : list));
        setHasNext(Boolean(res.pagination?.has_next));
        setPage(targetPage);
      } catch (err) {
        if (!append) setStories([]);
        if (err instanceof ApiClientError && err.status !== 503) {
          toast({ kind: 'error', title: err.message });
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filterArea, filterCategory, pageSize, searchQuery, toast]
  );

  useEffect(() => {
    void loadStories(1, false);
  }, [loadStories]);

  useEffect(() => {
    if (openMenuId === null) return;
    const closeMenu = () => setOpenMenuId(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [openMenuId]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setComposerFocused(true);
    setUploadingImage(true);
    try {
      const uploaded = await uploadImageViaBff(file);
      if (uploaded?.url) {
        setImageUrl(uploaded.url);
        toast({ kind: 'success', title: 'Foto berhasil dilampirkan' });
      }
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal mengunggah foto cerita',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = content.trim();
    if (clean.length < 3) {
      toast({ kind: 'error', title: 'Tuliskan cerita minimal 3 karakter.' });
      return;
    }
    setPosting(true);
    try {
      const res = await bffFetch<{ data: CommunityStoryItem }>('/api/bff/api/v1/stories', {
        method: 'POST',
        body: JSON.stringify({
          content: clean,
          category,
          area_tag: areaTag.trim() || null,
          image_url: imageUrl,
        }),
      });
      if (res?.data) {
        setFreshPostId(res.data.id);
        setStories((prev) => [res.data, ...prev]);
      }
      setContent('');
      setAreaTag('');
      setImageUrl(null);
      if (mode === 'home') setComposerFocused(false);
      toast({ kind: 'success', title: 'Cerita kamu sudah tayang di Beranda!' });
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal membagikan cerita',
      });
    } finally {
      setPosting(false);
    }
  };

  const handleToggleLike = async (story: CommunityStoryItem) => {
    const becomingLiked = !story.is_liked_by_me;
    if (becomingLiked) {
      setBurstKeys((prev) => ({ ...prev, [story.id]: (prev[story.id] || 0) + 1 }));
    }

    setStories((prev) =>
      prev.map((item) =>
        item.id === story.id
          ? {
              ...item,
              is_liked_by_me: becomingLiked,
              likes_count: Math.max(0, item.likes_count + (becomingLiked ? 1 : -1)),
            }
          : item
      )
    );
    try {
      const res = await bffFetch<{ is_liked_by_me: boolean; likes_count: number }>(
        `/api/bff/api/v1/stories/${story.id}/like`,
        { method: 'POST' }
      );
      setStories((prev) =>
        prev.map((item) =>
          item.id === story.id
            ? {
                ...item,
                is_liked_by_me: Boolean(res.is_liked_by_me),
                likes_count: Number(res.likes_count ?? item.likes_count),
              }
            : item
        )
      );
    } catch (err) {
      void loadStories(1, false);
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal menyukai cerita',
      });
    }
  };

  const handleToggleComments = async (storyId: number) => {
    if (openCommentsId === storyId) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(storyId);
    if (commentsMap[storyId]) return;
    setLoadingCommentsId(storyId);
    try {
      const res = await bffFetch<{ data: StoryCommentItem[] }>(
        `/api/bff/api/v1/stories/${storyId}/comments?page_size=30`
      );
      setCommentsMap((prev) => ({ ...prev, [storyId]: Array.isArray(res.data) ? res.data : [] }));
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal memuat komentar',
      });
    } finally {
      setLoadingCommentsId(null);
    }
  };

  const handleSendComment = async (storyId: number) => {
    const draft = (commentDrafts[storyId] || '').trim();
    if (!draft) return;
    setSendingCommentId(storyId);
    try {
      const res = await bffFetch<{ data: StoryCommentItem; comments_count?: number }>(
        `/api/bff/api/v1/stories/${storyId}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ content: draft }),
        }
      );
      if (res?.data) {
        setCommentsMap((prev) => ({
          ...prev,
          [storyId]: [...(prev[storyId] || []), res.data],
        }));
      }
      setStories((prev) =>
        prev.map((item) =>
          item.id === storyId
            ? { ...item, comments_count: Number(res.comments_count ?? item.comments_count + 1) }
            : item
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [storyId]: '' }));
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal mengirim komentar',
      });
    } finally {
      setSendingCommentId(null);
    }
  };

  const handleShareStory = async (story: CommunityStoryItem) => {
    const shareText = `${story.author_name} di Cerita Anak Kost CariKostKita:\n"${story.content}"\nhttps://carikostkita.my.id/app/cerita`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Cerita Anak Kost CariKostKita', text: shareText });
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        toast({ kind: 'success', title: 'Teks cerita disalin ke clipboard' });
      }
    } catch {
      // Ignore user-cancelled native share sheet
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await bffFetch(`/api/bff/api/v1/stories/${deleteTargetId}`, { method: 'DELETE' });
      setStories((prev) => prev.filter((item) => item.id !== deleteTargetId));
      setDeleteTargetId(null);
      toast({ kind: 'success', title: 'Cerita berhasil dihapus' });
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal menghapus cerita',
      });
    } finally {
      setDeleting(false);
    }
  };

  const submitReport = async () => {
    if (!reportTargetId || reportReason.trim().length < 3) {
      toast({ kind: 'error', title: 'Tuliskan alasan laporan minimal 3 karakter.' });
      return;
    }
    setReporting(true);
    try {
      await bffFetch(`/api/bff/api/v1/stories/${reportTargetId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason.trim() }),
      });
      setReportTargetId(null);
      setReportReason('');
      toast({ kind: 'success', title: 'Laporan dikirim ke Admin untuk ditinjau' });
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal melaporkan cerita',
      });
    } finally {
      setReporting(false);
    }
  };

  const myAvatarUrl = normalizeMediaUrl(user?.avatar_url);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#261B19]">Cerita Anak Kost</h2>
          <p className="text-xs text-[#5C4E4B]">
            Bagikan keseharian di kost, info warung atau halte sekitar kampus, dan tips untuk sesama pencari.
          </p>
        </div>
        {mode === 'home' && (
          <Link
            href="/app/cerita"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#790F13] hover:underline whitespace-nowrap"
          >
            Lihat Semua Cerita
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* FB-Style Post Composer */}
      <form
        onSubmit={handlePublish}
        className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 shadow-sm transition-shadow focus-within:shadow-md focus-within:border-[#D8B48A]"
      >
        <div className="flex items-start gap-3">
          {myAvatarUrl ? (
            <img
              src={myAvatarUrl}
              alt={user?.nama || 'Profil'}
              className="h-10 w-10 rounded-full object-cover border-2 border-[#E8C589] shrink-0"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#790F13] text-xs font-extrabold text-[#FCFAF5] ring-2 ring-[#E8C589]/70">
              {initialsOf(user?.nama)}
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2.5">
            <textarea
              value={content}
              onFocus={() => setComposerFocused(true)}
              onChange={(e) => setContent(e.target.value)}
              rows={composerFocused || content.length > 0 ? 3 : 1}
              maxLength={1000}
              placeholder={`Apa cerita kostmu hari ini, ${user?.nama?.split(' ')[0] || 'teman'}?`}
              className="w-full rounded-2xl border border-[#E8E0D5] bg-[#FCFAF5] px-4 py-2.5 text-sm text-[#261B19] placeholder:text-[#7A6B67] focus:border-[#790F13] focus:bg-white focus:outline-none resize-none transition-all duration-200"
            />

            {imageUrl && (
              <div className="ckk-story-enter relative inline-block rounded-xl overflow-hidden border border-[#E8E0D5]">
                <img
                  src={normalizeMediaUrl(imageUrl) || imageUrl}
                  alt="Lampiran cerita"
                  className="max-h-56 w-auto object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black active:scale-95 transition"
                  aria-label="Hapus foto lampiran"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Category Pills + Actions */}
        {(composerFocused || content.length > 0 || imageUrl) && (
          <div className="ckk-comment-drawer-in mt-3 pt-3 border-t border-[#F0EAE0] space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCategory(opt.key)}
                  className={`h-7 rounded-full px-3 text-[11px] font-bold transition active:scale-95 ${
                    category === opt.key
                      ? 'bg-[#790F13] text-white shadow-xs'
                      : 'bg-[#FCFAF5] text-[#5C4E4B] border border-[#E8E0D5] hover:border-[#790F13]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 pt-2.5 border-t border-[#F4EFE6] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImagePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImage}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-3 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] active:scale-95 disabled:opacity-50 transition"
            >
              {uploadingImage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5 text-[#790F13]" />
              )}
              <span>{uploadingImage ? 'Mengunggah...' : 'Foto'}</span>
            </button>

            <input
              type="text"
              value={areaTag}
              onFocus={() => setComposerFocused(true)}
              onChange={(e) => setAreaTag(e.target.value)}
              list="story-area-presets"
              maxLength={60}
              placeholder="Tag area (mis. Panam)"
              className="h-9 w-36 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-3 text-xs font-medium text-[#261B19] placeholder:text-[#8A7C78] focus:border-[#790F13] focus:outline-none"
            />
            <datalist id="story-area-presets">
              {AREA_PRESETS.map((area) => (
                <option key={area} value={area} />
              ))}
            </datalist>
          </div>

          <button
            type="submit"
            disabled={posting || uploadingImage || content.trim().length < 3}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5E0A0D] active:scale-95 disabled:opacity-50 transition"
          >
            {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>{posting ? 'Membagikan...' : 'Bagikan Cerita'}</span>
          </button>
        </div>
      </form>

      {/* Filter bar in Full mode */}
      {mode === 'full' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E8E0D5] bg-white p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCategory('ALL')}
              className={`h-8 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                filterCategory === 'ALL'
                  ? 'bg-[#790F13] text-white'
                  : 'bg-[#FCFAF5] text-[#5C4E4B] border border-[#E8E0D5] hover:border-[#790F13]'
              }`}
            >
              Semua
            </button>
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilterCategory(opt.key)}
                className={`h-8 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                  filterCategory === opt.key
                    ? 'bg-[#790F13] text-white'
                    : 'bg-[#FCFAF5] text-[#5C4E4B] border border-[#E8E0D5] hover:border-[#790F13]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8A7C78]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari cerita..."
                className="h-9 w-full rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] pl-8 pr-3 text-xs text-[#261B19] focus:border-[#790F13] focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
              placeholder="Filter area"
              className="h-9 w-28 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-2.5 text-xs text-[#261B19] focus:border-[#790F13] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Stories List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-[#EFE7DB]" />
                <div className="space-y-2 flex-1">
                  <div className="h-3.5 w-36 rounded bg-[#EFE7DB]" />
                  <div className="h-2.5 w-24 rounded bg-[#F5EFE6]" />
                </div>
              </div>
              <div className="h-3 w-full rounded bg-[#F5EFE6]" />
              <div className="h-3 w-4/5 rounded bg-[#F5EFE6]" />
              <div className="h-8 w-full rounded-xl bg-[#FCFAF5]" />
            </div>
          ))}
        </div>
      ) : stories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D8CEBF] bg-white p-6 text-center space-y-1">
          <p className="text-sm font-extrabold text-[#261B19]">Belum ada cerita kost yang dibagikan</p>
          <p className="text-xs text-[#5C4E4B]">
            Jadilah yang pertama menulis cerita keseharian atau info sekitar kampus di atas!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {stories.map((story, idx) => {
            const authorAvatar = normalizeMediaUrl(story.author_avatar_url);
            const postPhoto = normalizeMediaUrl(story.image_url);
            const commentsOpen = openCommentsId === story.id;
            const comments = commentsMap[story.id] || [];
            const isFresh = freshPostId === story.id;
            const isLongText = story.content.length > 220;
            const isExpanded = Boolean(expandedTextIds[story.id]);
            const likeSummary = formatLikeSummary(story.is_liked_by_me, story.likes_count);
            const burstKey = burstKeys[story.id] || 0;

            return (
              <article
                key={story.id}
                style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                className={`rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 shadow-sm transition hover:shadow-md space-y-3 ${
                  isFresh ? 'ckk-story-new-glow' : 'ckk-story-enter'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {authorAvatar ? (
                      <img
                        src={authorAvatar}
                        alt={story.author_name}
                        className="h-10 w-10 rounded-full object-cover border border-[#E8C589] shrink-0"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FDF2F2] border border-[#F0CECE] text-xs font-extrabold text-[#790F13]">
                        {initialsOf(story.author_name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-extrabold text-[#261B19] truncate">{story.author_name}</p>
                        <span className="rounded-full bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5 text-[10px] font-bold text-[#790F13]">
                          {categoryLabel(story.category)}
                        </span>
                        {story.area_tag && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFF7E6] border border-[#E8C589] px-2 py-0.5 text-[10px] font-bold text-[#6B4A10]">
                            <MapPin className="h-2.5 w-2.5" />
                            {story.area_tag}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#7A6B67]">
                        <span>{formatRelativeTime(story.created_at)}</span>
                        <span>-</span>
                        <Globe2 className="h-3 w-3 text-[#8A7C78]" />
                        <span>{story.kost_name ? `di ${story.kost_name}` : 'Komunitas Kost'}</span>
                      </p>
                    </div>
                  </div>

                  {/* 3-dot Menu */}
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenMenuId((prev) => (prev === story.id ? null : story.id))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#7A6B67] hover:bg-[#FCFAF5] hover:text-[#261B19] active:scale-95 transition"
                      aria-label="Menu opsi cerita"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {openMenuId === story.id && (
                      <div className="ckk-comment-drawer-in absolute right-0 top-9 z-30 w-44 rounded-xl border border-[#E8E0D5] bg-white p-1.5 shadow-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            void handleShareStory(story);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold text-[#261B19] hover:bg-[#FCFAF5]"
                        >
                          <Copy className="h-3.5 w-3.5 text-[#5C4E4B]" />
                          <span>Salin Teks</span>
                        </button>
                        {story.is_owner ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeleteTargetId(story.id);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold text-[#B91C1C] hover:bg-[#FDF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus Cerita</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setReportTargetId(story.id);
                              setReportReason('');
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold text-[#790F13] hover:bg-[#FDF2F2]"
                          >
                            <Flag className="h-3.5 w-3.5" />
                            <span>Laporkan Cerita</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Body with FB-style expand toggle */}
                <div>
                  <p
                    className={`text-sm text-[#261B19] leading-relaxed whitespace-pre-line ${
                      isLongText && !isExpanded ? 'line-clamp-4' : ''
                    }`}
                  >
                    {story.content}
                  </p>
                  {isLongText && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTextIds((prev) => ({ ...prev, [story.id]: !isExpanded }))
                      }
                      className="mt-1 text-xs font-extrabold text-[#790F13] hover:underline"
                    >
                      {isExpanded ? 'Sembunyikan' : 'Lihat selengkapnya'}
                    </button>
                  )}
                </div>

                {/* Optional Photo (tap to open Lightbox) */}
                {postPhoto && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxPhoto({
                        url: postPhoto,
                        caption: `${story.author_name} - ${story.content.slice(0, 120)}`,
                      })
                    }
                    className="group block w-full overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] focus:outline-none"
                  >
                    <img
                      src={postPhoto}
                      alt={`Foto cerita ${story.author_name}`}
                      className="max-h-[420px] w-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
                    />
                  </button>
                )}

                {/* FB-style Engagement Summary Row */}
                {(story.likes_count > 0 || story.comments_count > 0) && (
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[#6A5D5A]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {story.likes_count > 0 && (
                        <>
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#790F13] text-white shadow-xs">
                            <Heart className="h-3 w-3 fill-white" />
                          </span>
                          <span className="truncate font-semibold">{likeSummary}</span>
                        </>
                      )}
                    </div>
                    {story.comments_count > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleToggleComments(story.id)}
                        className="font-semibold hover:underline hover:text-[#790F13]"
                      >
                        {story.comments_count} komentar
                      </button>
                    )}
                  </div>
                )}

                {/* Action Bar with HeartBurst & Press Motion */}
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#F2ECE3]">
                  <button
                    type="button"
                    onClick={() => void handleToggleLike(story)}
                    className={`relative inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition active:scale-95 ${
                      story.is_liked_by_me
                        ? 'bg-[#FDF2F2] text-[#790F13] border border-[#F0CECE]'
                        : 'text-[#5C4E4B] hover:bg-[#FCFAF5]'
                    }`}
                  >
                    <span className="relative inline-flex items-center justify-center">
                      <HeartBurst burstKey={burstKey} />
                      <Heart
                        key={`h-${story.id}-${burstKey}`}
                        className={`h-4 w-4 transition-transform ${
                          story.is_liked_by_me ? 'fill-[#790F13] text-[#790F13]' : ''
                        } ${burstKey > 0 && story.is_liked_by_me ? 'ckk-heart-pop' : ''}`}
                      />
                    </span>
                    <span>Suka</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleComments(story.id)}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition active:scale-95 ${
                      commentsOpen
                        ? 'bg-[#790F13] text-white'
                        : 'text-[#5C4E4B] hover:bg-[#FCFAF5]'
                    }`}
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Komentar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareStory(story)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold text-[#5C4E4B] hover:bg-[#FCFAF5] active:scale-95 transition"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Bagikan</span>
                  </button>
                </div>

                {/* Animated Inline Comments Drawer */}
                {commentsOpen && (
                  <div className="ckk-comment-drawer-in mt-2 space-y-3 rounded-xl bg-[#FCFAF5] border border-[#E8E0D5] p-3.5">
                    {loadingCommentsId === story.id ? (
                      <div className="space-y-2 animate-pulse">
                        <div className="h-9 rounded-xl bg-white" />
                        <div className="h-9 w-4/5 rounded-xl bg-white" />
                      </div>
                    ) : comments.length === 0 ? (
                      <p className="text-xs text-[#6A5D5A]">Belum ada komentar. Jadilah yang pertama membalas.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {comments.map((cm) => (
                          <div
                            key={cm.id}
                            className="ckk-story-enter flex items-start gap-2.5"
                          >
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FDF2F2] border border-[#F0CECE] text-[10px] font-extrabold text-[#790F13] mt-0.5">
                              {initialsOf(cm.author_name)}
                            </div>
                            <div className="flex-1 rounded-2xl bg-white border border-[#EEE7DC] px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-[#261B19]">{cm.author_name}</span>
                                <span className="text-[10px] text-[#8A7C78]">
                                  {formatRelativeTime(cm.created_at)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#3F322F] leading-relaxed">{cm.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentDrafts[story.id] || ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [story.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSendComment(story.id);
                          }
                        }}
                        maxLength={500}
                        placeholder="Tulis komentar..."
                        className="h-9 flex-1 rounded-full border border-[#D8CEBF] bg-white px-3.5 text-xs text-[#261B19] focus:border-[#790F13] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSendComment(story.id)}
                        disabled={sendingCommentId === story.id || !(commentDrafts[story.id] || '').trim()}
                        className="inline-flex h-9 items-center gap-1 rounded-full bg-[#790F13] px-3.5 text-xs font-extrabold text-white hover:bg-[#5E0A0D] active:scale-95 disabled:opacity-50 transition"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Kirim</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {mode === 'full' && hasNext && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => void loadStories(page + 1, true)}
                disabled={loadingMore}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#D8CEBF] bg-white px-5 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] active:scale-95 disabled:opacity-50 transition"
              >
                {loadingMore ? 'Memuat...' : 'Muat Cerita Lainnya'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="ckk-comment-drawer-in fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Tutup pratinjau foto"
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl max-h-[88vh] flex flex-col items-center gap-3"
          >
            <img
              src={lightboxPhoto.url}
              alt="Foto cerita"
              className="max-h-[78vh] w-auto rounded-2xl object-contain shadow-2xl"
            />
            <p className="text-center text-xs text-white/85 max-w-lg">{lightboxPhoto.caption}</p>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => void confirmDelete()}
        title="Hapus Cerita?"
        message="Cerita yang dihapus tidak akan tampil lagi di beranda komunitas."
        confirmLabel="Ya, Hapus"
        loading={deleting}
        destructive
      />

      {reportTargetId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="ckk-story-enter w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-base font-extrabold text-[#261B19]">Laporkan Cerita</h3>
            <p className="text-xs text-[#5C4E4B]">
              Beri tahu Admin alasan postingan ini melanggar ketentuan komunitas.
            </p>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="Contoh: Spam promosi, bahasa tidak pantas, atau informasi palsu"
              className="w-full rounded-xl border border-[#D8CEBF] p-3 text-xs text-[#261B19] focus:border-[#790F13] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTargetId(null)}
                className="h-9 rounded-xl border border-[#D8CEBF] px-4 text-xs font-bold text-[#261B19]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void submitReport()}
                disabled={reporting}
                className="h-9 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {reporting ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
