'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Send,
  MessageSquare,
  Building2,
  Search,
  ArrowLeft,
  Check,
  CheckCheck,
  ListPlus,
  ExternalLink,
  Menu,
  Bell,
  X,
  ChevronDown,
  ImagePlus,
  Video as VideoIcon,
  Loader2,
} from 'lucide-react';
import type { ChatMessage, ChatThread } from '@/lib/types';
import { formatDateId, buildKostSlug, normalizeMediaUrl } from '@/lib/slug';
import { bffFetch, uploadChatMediaViaBff, ApiClientError } from '@/lib/bff-client';
import { encodeChatMediaMessage, parseChatMediaMessage } from '@/lib/chat-media';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { usePortalDrawer } from '@/components/layout/PortalShell';
import { ChatWorkspaceSkeleton, EmptyState, ListRowSkeleton } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { ChatMessageContent } from '@/components/chat/ChatMessageContent';

const SEEKER_QUICK_REPLIES = [
  'Halo, apakah masih ada kamar kosong untuk bulan ini?',
  'Boleh saya jadwalkan survei lokasi kost dalam waktu dekat?',
  'Apakah harga sewa sudah termasuk biaya listrik dan air?',
];

const OWNER_QUICK_REPLIES = [
  'Halo! Terima kasih sudah menghubungi. Kamar tersedia, silakan jika ingin survei lokasi.',
  'Silakan informasikan rencana tanggal masuk dan tipe kamar yang Anda minati.',
  'Baik, Anda bisa langsung ajukan jadwal survei atau booking melalui halaman detail kost.',
];

function getDateGroupKey(dateStr?: string | null): string {
  if (!dateStr) return 'unknown';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateGroupLabel(dateStr?: string | null): string {
  if (!dateStr) return 'Percakapan';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const yest = new Date(now.getTime() - 86400000);
  const yesterdayKey = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
  const key = getDateGroupKey(dateStr);
  if (key === todayKey) return 'Hari Ini';
  if (key === yesterdayKey) return 'Kemarin';
  return formatDateId(dateStr, false);
}

function formatMessageTime(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function formatThreadTimestamp(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getTime() - 86400000);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const targetKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (targetKey === todayKey) return formatMessageTime(dateStr);
  if (targetKey === yestKey) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d);
}

function ThreadAvatar({
  name,
  url,
  size = 'md',
}: {
  name: string;
  url?: string | null;
  size?: 'sm' | 'md';
}) {
  const [imgErr, setImgErr] = useState(false);
  const cleanUrl = !imgErr ? normalizeMediaUrl(url) : null;
  const dim = size === 'sm' ? 'h-10 w-10 text-xs' : 'h-11 w-11 text-sm';

  if (cleanUrl) {
    return (
      <img
        src={cleanUrl}
        alt={name}
        onError={() => setImgErr(true)}
        className={`${dim} shrink-0 rounded-xl object-cover border border-[#E8E0D5] bg-[#F6F2EA]`}
      />
    );
  }

  return (
    <span
      className={`flex ${dim} shrink-0 items-center justify-center rounded-xl bg-[#790F13] font-extrabold text-white`}
    >
      {(name || 'K').slice(0, 1).toUpperCase()}
    </span>
  );
}

export function ChatWorkspace({
  basePath = '/app/chat',
  selectedChatId,
  viewerMode = 'all',
}: {
  basePath?: string;
  selectedChatId?: number | null;
  viewerMode?: 'all' | 'owner';
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { toggleSidebar, unreadNotif } = usePortalDrawer();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [threadQuery, setThreadQuery] = useState('');
  const [activeId, setActiveId] = useState<number | null>(selectedChatId || null);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>(selectedChatId ? 'chat' : 'list');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<{
    file: File;
    previewUrl: string;
    kind: 'image' | 'video';
  } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeIdRef = useRef<number | null>(activeId);
  const isNearBottomRef = useRef(true);
  const forceScrollRef = useRef(true);
  activeIdRef.current = activeId;

  useEffect(() => {
    if (selectedChatId) {
      setActiveId(selectedChatId);
      setMobileView('chat');
    }
  }, [selectedChatId]);

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch('/api/bff/api/v1/chats?page=1&page_size=50', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        let list = Array.isArray(json?.data) ? (json.data as ChatThread[]) : [];
        if (viewerMode === 'owner' && user?.id) {
          const filtered = list.filter((c) => String(c.owner_id) === String(user.id));
          if (filtered.length > 0 || list.length === 0) list = filtered;
        }
        setThreads(list);
        if (!activeIdRef.current && list.length > 0 && selectedChatId === undefined) {
          setActiveId(list[0].id);
        }
      }
    } finally {
      setLoadingThreads(false);
    }
  }, [selectedChatId, user?.id, viewerMode]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const loadMessages = useCallback(async (chatId: number, silent = false) => {
    if (!silent) setLoadingMessages(true);
    try {
      const res = await fetch(`/api/bff/api/v1/chats/${chatId}/messages?page=1&page_size=100`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setMessages(Array.isArray(json?.data) ? (json.data as ChatMessage[]) : []);
        await fetch(`/api/bff/api/v1/chats/${chatId}/read`, {
          method: 'PATCH',
          credentials: 'same-origin',
        }).catch(() => null);
      }
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!activeId) return;
    forceScrollRef.current = true;
    setShowJumpToLatest(false);
    void loadMessages(activeId);
  }, [activeId, loadMessages]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    if (forceScrollRef.current || isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      forceScrollRef.current = false;
      setShowJumpToLatest(false);
    }
  }, [messages.length, activeId]);

  // Auto-resize textarea cleanly up to max-h-32 (128px)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft]);

  // Real-time WebSocket with auto-reconnect + fast background sync without manual refresh
  useEffect(() => {
    const threadsTimer = setInterval(() => {
      void loadThreads();
    }, 4000);

    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadThreads();
      }
    };
    window.addEventListener('focus', onVisibleOrFocus);
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    return () => {
      clearInterval(threadsTimer);
      window.removeEventListener('focus', onVisibleOrFocus);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
    };
  }, [loadThreads]);

  useEffect(() => {
    if (!activeId) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByEffect = false;

    async function connectWs() {
      try {
        const tokRes = await fetch('/api/auth/ws-token', { credentials: 'same-origin', cache: 'no-store' });
        if (!tokRes.ok || closedByEffect) return;
        const tokJson = await tokRes.json();
        if (!tokJson?.token || !tokJson?.ws_base_url || closedByEffect) return;

        ws = new WebSocket(
          `${tokJson.ws_base_url}/api/v1/chats/ws/${activeId}?token=${encodeURIComponent(tokJson.token)}`
        );
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (!closedByEffect) {
            reconnectTimer = setTimeout(() => {
              void connectWs();
            }, 3000);
          }
        };
        ws.onerror = () => setWsConnected(false);
        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload?.type === 'new_message' && payload?.data) {
              const incoming = payload.data as ChatMessage;
              setMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
              );
              setThreads((prev) =>
                prev.map((t) =>
                  t.id === activeId
                    ? { ...t, last_message: incoming.message, last_message_at: incoming.created_at }
                    : t
                )
              );
            }
          } catch {
            // Ignore heartbeat pong
          }
        };
      } catch {
        setWsConnected(false);
      }
    }

    void connectWs();

    const pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void fetch(`/api/bff/api/v1/chats/${activeId}/messages?page=1&page_size=100`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json && Array.isArray(json.data)) {
            const serverList = json.data as ChatMessage[];
            setMessages((prev) => {
              const pendingOptimistic = prev.filter((m) => m.id < 0);
              if (pendingOptimistic.length === 0) return serverList;
              const serverTexts = new Set(
                serverList
                  .filter((m) => String(m.sender_id) === String(user?.id))
                  .map((m) => m.message)
              );
              const stillPending = pendingOptimistic.filter((m) => !serverTexts.has(m.message));
              return [...serverList, ...stillPending];
            });
          }
        })
        .catch(() => null);
    }, 2500);

    return () => {
      closedByEffect = true;
      setWsConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(pollTimer);
      if (ws && ws.readyState < 2) ws.close();
    };
  }, [activeId]);

  const clearPendingMedia = useCallback(() => {
    setPendingMedia((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  useEffect(() => {
    return () => {
      if (pendingMedia?.previewUrl) URL.revokeObjectURL(pendingMedia.previewUrl);
    };
  }, [pendingMedia]);

  const handleMediaPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name);
    const maxBytes = isVideo ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast({
        title: isVideo ? 'Ukuran video maksimal 25 MB' : 'Ukuran foto maksimal 10 MB',
        kind: 'error',
      });
      e.target.value = '';
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setPendingMedia((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return { file, previewUrl, kind: isVideo ? 'video' : 'image' };
    });
    e.target.value = '';
  };

  const sendDraftText = async () => {
    if (!activeId || sending || uploadingMedia) return;
    const text = draft.trim();
    const attached = pendingMedia;
    if (!text && !attached) return;

    setSending(true);
    let finalMessage = text;

    if (attached) {
      setUploadingMedia(true);
      try {
        const uploaded = await uploadChatMediaViaBff(attached.file);
        const mediaType = uploaded.media_type || attached.kind;
        finalMessage = encodeChatMediaMessage(mediaType, uploaded.url, text);
      } catch (err) {
        toast({
          title: err instanceof ApiClientError ? err.message : 'Gagal mengunggah foto/video',
          kind: 'error',
        });
        setUploadingMedia(false);
        setSending(false);
        return;
      } finally {
        setUploadingMedia(false);
      }
    }

    const optimisticId = -Date.now();
    const optimisticMsg: ChatMessage = {
      id: optimisticId,
      chat_id: activeId,
      sender_id: Number(user?.id ?? 0),
      message: finalMessage,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    setDraft('');
    clearPendingMedia();
    setShowQuickReplies(false);
    forceScrollRef.current = true;
    setMessages((prev) => [...prev, optimisticMsg]);
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeId
          ? { ...t, last_message: finalMessage, last_message_at: optimisticMsg.created_at }
          : t
      )
    );
    try {
      const res = await bffFetch<{ data: ChatMessage }>(`/api/bff/api/v1/chats/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: finalMessage }),
      });
      if (res?.data) {
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== optimisticId);
          return withoutTemp.some((m) => m.id === res.data.id)
            ? withoutTemp
            : [...withoutTemp, res.data];
        });
      }
      void loadThreads();
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      if (!attached) setDraft(text);
      toast({ title: 'Gagal mengirim pesan', kind: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendDraftText();
  };

  const filteredThreads = useMemo(() => {
    const q = threadQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => {
      const isSelfOwner = String(t.owner_id) === String(user?.id);
      const peerName = isSelfOwner
        ? t.pencari_name || `Pencari #${t.user_id}`
        : t.owner_name || `Pemilik #${t.owner_id}`;
      return (
        peerName.toLowerCase().includes(q) ||
        (t.nama_kost || '').toLowerCase().includes(q) ||
        (t.last_message || '').toLowerCase().includes(q)
      );
    });
  }, [threads, threadQuery, user?.id]);

  const activeThread = threads.find((t) => t.id === activeId) || null;
  const activeIsOwnerSelf = activeThread ? String(activeThread.owner_id) === String(user?.id) : viewerMode === 'owner';
  const quickReplies = activeIsOwnerSelf ? OWNER_QUICK_REPLIES : SEEKER_QUICK_REPLIES;

  if (loadingThreads) {
    return <ChatWorkspaceSkeleton />;
  }

  if (threads.length === 0) {
    return (
      <div className="relative flex flex-1 h-full min-h-0 items-center justify-center p-6 overflow-hidden">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Buka atau tutup navigasi"
          className="absolute left-4 top-4 inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] shadow-sm hover:border-[#790F13] hover:text-[#790F13] transition"
        >
          <Menu className="h-5 w-5" />
        </button>
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="Belum Ada Percakapan"
          description={
            viewerMode === 'owner'
              ? 'Percakapan dari calon penyewa yang menghubungi kost Anda akan muncul di sini secara real-time.'
              : 'Mulai percakapan dengan menekan tombol "Chat Pemilik" pada halaman detail kost.'
          }
          action={
            viewerMode === 'owner' ? undefined : (
              <Link
                href="/app/cari"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                Cari Kost Sekarang
              </Link>
            )
          }
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)] xl:grid-cols-[370px_minmax(0,1fr)] h-full w-full flex-1 min-h-0 bg-white overflow-hidden">
      {/* Left Thread List */}
      <aside
        className={`${
          mobileView === 'list' ? 'flex' : 'hidden lg:flex'
        } flex-col min-h-0 h-full border-r border-[#E8E0D5] bg-white overflow-hidden`}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E8E0D5] bg-[#FCFAF5] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Buka atau tutup navigasi"
                className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
              >
                <Menu className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#261B19] truncate">
                Percakapan
              </h2>
            </div>
            <span className="rounded-full bg-[#FDF2F2] border border-[#F0CECE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#790F13] tabular-nums shrink-0">
              {threads.length}
            </span>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
            <input
              type="text"
              value={threadQuery}
              onChange={(e) => setThreadQuery(e.target.value)}
              placeholder="Cari nama kontak atau kost..."
              className="h-10 w-full rounded-xl border border-[#D8CEBF] bg-white pl-9 pr-9 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15"
            />
            {threadQuery && (
              <button
                type="button"
                onClick={() => setThreadQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6A5D5A] hover:bg-[#F6F2EA] hover:text-[#261B19]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#E8E0D5]/80">
          {filteredThreads.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6A5D5A]">
              Tidak ada percakapan yang cocok dengan pencarian Anda.
            </div>
          ) : (
            filteredThreads.map((t) => {
              const isSelected = t.id === activeId;
              const isSelfOwner = String(t.owner_id) === String(user?.id);
              const peerName = isSelfOwner
                ? t.pencari_name || `Pencari #${t.user_id}`
                : t.owner_name || `Pemilik #${t.owner_id}`;
              const peerAvatar = isSelfOwner ? t.pencari_avatar_url : t.owner_avatar_url;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveId(t.id);
                    setMobileView('chat');
                    if (basePath.startsWith('/app/chat')) {
                      window.history.replaceState(null, '', `${basePath}/${t.id}`);
                    }
                  }}
                  className={`w-full text-left px-4 sm:px-5 py-3.5 flex items-start gap-3 border-l-[3px] transition ${
                    isSelected
                      ? 'bg-[#FDF2F2]/90 border-l-[#790F13]'
                      : 'border-l-transparent hover:bg-[#FCFAF5]'
                  }`}
                >
                  <ThreadAvatar name={peerName} url={peerAvatar} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-[#261B19] truncate">{peerName}</p>
                      <span className="text-[11px] font-semibold text-[#6A5D5A] tabular-nums shrink-0">
                        {formatThreadTimestamp(t.last_message_at || t.created_at)}
                      </span>
                    </div>
                    <p className="flex items-center gap-1 text-xs font-semibold text-[#790F13] truncate">
                      <Building2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t.nama_kost || `Kost #${t.kost_id}`}</span>
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-[#5C4E4B] line-clamp-1 flex-1">
                        {parseChatMediaMessage(t.last_message).previewText || 'Belum ada pesan terbaru'}
                      </p>
                      {(t.unread_count || 0) > 0 && (
                        <span className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-[#790F13] px-1 text-[10px] font-extrabold text-white tabular-nums">
                          {t.unread_count! > 99 ? '99+' : t.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Conversation Pane */}
      <section
        className={`${
          mobileView === 'chat' ? 'flex' : 'hidden lg:flex'
        } relative flex-col min-h-0 h-full bg-[#F6F1E7]/75 overflow-hidden`}
      >
        {activeThread ? (
          <>
            {/* Conversation Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E8E0D5] px-3.5 sm:px-6 py-3 bg-white shrink-0">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  aria-label="Kembali ke daftar percakapan"
                  className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] text-[#261B19] hover:bg-[#F6F2EA]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label="Buka navigasi sidebar"
                  className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13]"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <ThreadAvatar
                  name={
                    activeIsOwnerSelf
                      ? activeThread.pencari_name || `Pencari #${activeThread.user_id}`
                      : activeThread.owner_name || `Pemilik #${activeThread.owner_id}`
                  }
                  url={activeIsOwnerSelf ? activeThread.pencari_avatar_url : activeThread.owner_avatar_url}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-extrabold text-[#261B19] truncate leading-tight">
                    {activeIsOwnerSelf
                      ? activeThread.pencari_name || `Pencari #${activeThread.user_id}`
                      : activeThread.owner_name || `Pemilik #${activeThread.owner_id}`}
                  </p>
                  <Link
                    href={`${viewerMode === 'owner' ? '/kost' : '/app/kost'}/${buildKostSlug({
                      id: activeThread.kost_id,
                      name: activeThread.nama_kost || 'kost',
                    })}`}
                    className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#790F13] hover:underline max-w-full"
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{activeThread.nama_kost || `Kost #${activeThread.kost_id}`}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </Link>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1 text-[11px] font-bold ${
                    wsConnected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-[#E8E0D5] bg-[#F6F2EA] text-[#5C4E4B]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      wsConnected ? 'bg-emerald-600 animate-pulse' : 'bg-[#6A5D5A]'
                    }`}
                  />
                  <span className="hidden sm:inline">{wsConnected ? 'Live Real-time' : 'Auto-Sync'}</span>
                </span>
                {viewerMode !== 'owner' && (
                  <Link
                    href="/app/notifikasi"
                    aria-label="Notifikasi"
                    title="Notifikasi"
                    className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadNotif > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#790F13] px-1 text-[10px] font-bold text-white tabular-nums">
                        {unreadNotif > 99 ? '99+' : unreadNotif}
                      </span>
                    )}
                  </Link>
                )}
              </div>
            </div>

            {/* Constrained Airy Message Timeline */}
            <div
              ref={messagesContainerRef}
              onScroll={() => {
                const el = messagesContainerRef.current;
                if (!el) return;
                const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                const nearBottom = distFromBottom < 96;
                isNearBottomRef.current = nearBottom;
                setShowJumpToLatest(!nearBottom && messages.length > 6);
              }}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5"
            >
              <div className="mx-auto w-full max-w-3xl h-full">
                {loadingMessages ? (
                  <ListRowSkeleton rows={5} />
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center py-10 px-4">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F2] text-[#790F13]">
                      <MessageSquare className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-extrabold text-[#261B19]">Mulai Percakapan</p>
                    <p className="mt-1 max-w-sm text-xs text-[#5C4E4B] leading-relaxed">
                      Belum ada riwayat pesan di ruang ini. Pilih salah satu pesan cepat di bawah atau tulis pertanyaan Anda.
                    </p>
                  </div>
                ) : (
                  <div>
                    {messages.map((msg, idx) => {
                      const prev = idx > 0 ? messages[idx - 1] : null;
                      const currDay = getDateGroupKey(msg.created_at);
                      const prevDay = prev ? getDateGroupKey(prev.created_at) : null;
                      const showDateDivider = idx === 0 || currDay !== prevDay;
                      const sameSenderAsPrev =
                        !showDateDivider && prev && String(prev.sender_id) === String(msg.sender_id);
                      const mine = String(msg.sender_id) === String(user?.id);

                      return (
                        <React.Fragment key={msg.id}>
                          {showDateDivider && (
                            <div className="my-5 flex justify-center first:mt-0">
                              <span className="rounded-full border border-[#E8E0D5] bg-white px-3.5 py-1 text-[11px] font-bold text-[#5C4E4B] shadow-sm">
                                {formatDateGroupLabel(msg.created_at)}
                              </span>
                            </div>
                          )}
                          <div
                            className={`flex ${mine ? 'justify-end' : 'justify-start'} ${
                              idx === 0 || showDateDivider ? '' : sameSenderAsPrev ? 'mt-1' : 'mt-3.5'
                            }`}
                          >
                            <div
                              className={`max-w-[85%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed break-words shadow-sm ${
                                mine
                                  ? 'bg-[#790F13] text-white rounded-br-sm'
                                  : 'bg-white border border-[#E8E0D5] text-[#261B19] rounded-bl-sm'
                              }`}
                            >
                              <ChatMessageContent
                                message={msg.message}
                                onOpenImage={(url) => setLightboxImageUrl(url)}
                              />
                              <div
                                className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                                  mine ? 'text-white/80' : 'text-[#6A5D5A]'
                                }`}
                              >
                                <span>{formatMessageTime(msg.created_at) || formatDateId(msg.created_at, true)}</span>
                                {mine &&
                                  (msg.is_read ? (
                                    <CheckCheck className="h-3.5 w-3.5" aria-label="Sudah dibaca" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" aria-label="Terkirim" />
                                  ))}
                              </div>
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {showJumpToLatest && (
              <button
                type="button"
                onClick={() => {
                  const el = messagesContainerRef.current;
                  if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
                  setShowJumpToLatest(false);
                }}
                className="absolute bottom-24 right-6 z-20 inline-flex items-center gap-1 rounded-full border border-[#D8CEBF] bg-white px-3 py-1.5 text-xs font-extrabold text-[#790F13] shadow-md hover:bg-[#FDF2F2] transition"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                Pesan terbaru
              </button>
            )}

            {/* Contextual Quick Replies */}
            {(messages.length === 0 || showQuickReplies) && (
              <div className="border-t border-[#E8E0D5]/80 bg-[#FCFAF5] px-4 sm:px-6 py-2.5 shrink-0">
                <div className="mx-auto w-full max-w-3xl flex flex-wrap gap-2">
                  {quickReplies.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      onClick={() => {
                        setDraft(reply);
                        setShowQuickReplies(false);
                        textareaRef.current?.focus();
                      }}
                      className="rounded-xl border border-[#D8CEBF] bg-white px-3 py-1.5 text-left text-xs font-semibold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
                    >
                      {reply}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Spacious Multiline Composer */}
            <form
              onSubmit={handleSend}
              className="border-t border-[#E8E0D5] bg-white px-3.5 sm:px-6 py-3 shrink-0"
            >
              <div className="mx-auto w-full max-w-3xl space-y-2">
                {pendingMedia && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-3 py-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {pendingMedia.kind === 'image' ? (
                        <img
                          src={pendingMedia.previewUrl}
                          alt="Pratinjau foto"
                          className="h-11 w-11 shrink-0 rounded-lg object-cover border border-[#E8E0D5]"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#790F13]/10 text-[#790F13]">
                          <VideoIcon className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#261B19] truncate">
                          {pendingMedia.file.name}
                        </p>
                        <p className="text-[11px] text-[#6A5D5A] tabular-nums">
                          {pendingMedia.kind === 'video' ? 'Video' : 'Foto'} ·{' '}
                          {(pendingMedia.file.size / (1024 * 1024)).toFixed(1)} MB
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearPendingMedia}
                      disabled={sending}
                      aria-label="Hapus lampiran"
                      className="rounded-lg p-1.5 text-[#5C4E4B] hover:bg-red-50 hover:text-red-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                  onChange={handleMediaPicked}
                  className="hidden"
                />

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickReplies((v) => !v)}
                    title="Tampilkan pesan cepat"
                    aria-label="Pesan cepat"
                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                      showQuickReplies
                        ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                        : 'border-[#D8CEBF] bg-[#FCFAF5] text-[#5C4E4B] hover:bg-[#F6F2EA]'
                    }`}
                  >
                    <ListPlus className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sending || uploadingMedia}
                    title="Kirim foto atau video (maks. foto 10MB, video 25MB)"
                    aria-label="Kirim foto atau video"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13] hover:text-[#790F13] disabled:opacity-50 transition"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>

                  <div className="flex-1 rounded-2xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 sm:px-4 py-2.5 focus-within:border-[#790F13] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#790F13]/15 transition">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void sendDraftText();
                        }
                      }}
                      placeholder={pendingMedia ? 'Tambahkan keterangan (opsional)...' : 'Tulis pesan Anda di sini...'}
                      className="w-full resize-none bg-transparent text-sm leading-relaxed text-[#261B19] placeholder:text-[#6A5D5A] focus:outline-none max-h-32 overflow-y-auto"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sending || uploadingMedia || (!draft.trim() && !pendingMedia)}
                    aria-label="Kirim pesan"
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#790F13] px-3.5 sm:px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 whitespace-nowrap transition"
                  >
                    {uploadingMedia ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span className="hidden sm:inline">
                      {uploadingMedia ? 'Mengunggah...' : sending ? 'Mengirim...' : 'Kirim'}
                    </span>
                  </button>
                </div>
                <p className="hidden sm:block text-[11px] text-[#6A5D5A]">
                  Tekan Enter untuk mengirim · Shift + Enter untuk baris baru · Mendukung foto (10 MB) &amp; video (25 MB)
                </p>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-[#E8E0D5] text-[#790F13]">
              <MessageSquare className="h-6 w-6" />
            </div>
            <p className="text-sm font-extrabold text-[#261B19]">Pilih Percakapan</p>
            <p className="mt-1 text-xs text-[#6A5D5A]">
              Pilih salah satu thread di panel kiri untuk membaca dan membalas pesan.
            </p>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(lightboxImageUrl)}
        onClose={() => setLightboxImageUrl(null)}
        title="Foto Lampiran Chat"
        maxWidthClass="max-w-3xl"
      >
        {lightboxImageUrl && (
          <div className="overflow-hidden rounded-xl bg-black/5">
            <img
              src={lightboxImageUrl}
              alt="Foto lampiran chat"
              className="max-h-[75vh] w-full object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
