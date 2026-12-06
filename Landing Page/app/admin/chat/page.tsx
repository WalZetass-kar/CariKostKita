'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MessageSquare,
  Search,
  Building2,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatThread } from '@/lib/types';
import { buildKostSlug, formatDateId } from '@/lib/slug';
import { bffFetch } from '@/lib/bff-client';
import { parseChatMediaMessage } from '@/lib/chat-media';
import { usePortalDrawer } from '@/components/layout/PortalShell';
import { EmptyState, LoadingSpinner } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { ChatMessageContent } from '@/components/chat/ChatMessageContent';

function getDayKey(dateStr?: string | null): string {
  if (!dateStr) return 'unknown';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayGroup(dateStr?: string | null): string {
  if (!dateStr) return 'Percakapan';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const now = new Date();
  const yest = new Date(now.getTime() - 86400000);
  if (getDayKey(dateStr) === `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`) return 'Hari Ini';
  if (getDayKey(dateStr) === `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`) return 'Kemarin';
  return formatDateId(dateStr, false);
}

function formatClockOrDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (getDayKey(dateStr) === `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`) {
    return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(d);
  }
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d);
}

export default function AdminChatPage() {
  const { toggleSidebar } = usePortalDrawer();
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeChat, setActiveChat] = useState<ChatThread | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const openChatMessages = useCallback(async (chat: ChatThread) => {
    setActiveChat(chat);
    setMobileView('chat');
    setLoadingMsgs(true);
    try {
      const res = await bffFetch<{ data: ChatMessage[] }>(`/api/bff/api/v1/admin/chats/${chat.id}/messages`);
      setMessages(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setMessages([]);
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await bffFetch<{ data: ChatThread[] }>('/api/bff/api/v1/admin/chats?page=1&page_size=50');
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setChats(list);
        if (list.length > 0) {
          setActiveChat(list[0]);
          const msgRes = await bffFetch<{ data: ChatMessage[] }>(
            `/api/bff/api/v1/admin/chats/${list[0].id}/messages`
          ).catch(() => null);
          if (active && msgRes) {
            setMessages(Array.isArray(msgRes.data) ? msgRes.data : []);
          }
        }
      } catch {
        if (active) setChats([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        (c.nama_kost || '').toLowerCase().includes(q) ||
        (c.pencari_name || '').toLowerCase().includes(q) ||
        (c.owner_name || '').toLowerCase().includes(q) ||
        (c.last_message || '').toLowerCase().includes(q)
    );
  }, [chats, query]);

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden bg-white">
      {loading ? (
        <div className="flex flex-1 h-full min-h-0 items-center justify-center p-6 overflow-hidden">
          <LoadingSpinner label="Memuat daftar percakapan..." />
        </div>
      ) : chats.length === 0 ? (
        <div className="relative flex flex-1 h-full min-h-0 items-center justify-center p-6 overflow-hidden">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Buka navigasi"
            className="lg:hidden absolute left-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] shadow-sm"
          >
            <Menu className="h-5 w-5" />
          </button>
          <EmptyState
            icon={<MessageSquare className="h-6 w-6" />}
            title="Belum Ada Percakapan"
            description="Belum ada log percakapan yang tercatat di sistem."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)] h-full w-full flex-1 min-h-0 bg-white overflow-hidden">
          {/* Left Thread Directory */}
          <aside
            className={`${
              mobileView === 'list' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0 h-full border-r border-[#E8E0D5] bg-white overflow-hidden`}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E8E0D5] bg-[#FCFAF5] space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    aria-label="Buka navigasi"
                    className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19]"
                  >
                    <Menu className="h-4 w-4" />
                  </button>
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#261B19] truncate">
                    Ruang Chat
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#F0CECE] bg-[#FDF2F2] px-2.5 py-0.5 text-[10px] font-extrabold text-[#790F13]">
                    <ShieldCheck className="h-3 w-3" />
                    Read-Only
                  </span>
                  <span className="rounded-full bg-[#FDF2F2] border border-[#F0CECE] px-2 py-0.5 text-[11px] font-extrabold text-[#790F13] tabular-nums">
                    {chats.length}
                  </span>
                </div>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari kost, pencari, atau pemilik..."
                  className="h-10 w-full rounded-xl border border-[#D8CEBF] bg-white pl-9 pr-9 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6A5D5A] hover:bg-[#F6F2EA] hover:text-[#261B19]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#E8E0D5]/80">
              {filteredChats.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6A5D5A]">
                  Tidak ada log chat yang sesuai filter.
                </div>
              ) : (
                filteredChats.map((c) => {
                  const selected = activeChat?.id === c.id;
                  const kostTitle = c.nama_kost || `Kost #${c.kost_id}`;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openChatMessages(c)}
                      className={`w-full text-left px-4 sm:px-5 py-3.5 flex items-start gap-3 border-l-[3px] transition ${
                        selected
                          ? 'bg-[#FDF2F2]/90 border-l-[#790F13]'
                          : 'border-l-transparent hover:bg-[#FCFAF5]'
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-xs font-extrabold text-white">
                        {kostTitle.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-extrabold text-[#261B19] truncate">
                            {kostTitle}
                          </p>
                          <span className="text-[11px] font-semibold text-[#6A5D5A] tabular-nums shrink-0">
                            {formatClockOrDate(c.last_message_at || c.created_at) || `#${c.id}`}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#790F13] truncate">
                          {c.pencari_name || `User #${c.user_id}`} ↔ {c.owner_name || `Owner #${c.owner_id}`}
                        </p>
                        <p className="text-xs text-[#5C4E4B] line-clamp-1">
                          {parseChatMediaMessage(c.last_message).previewText || 'Belum ada pesan'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Inspection Pane */}
          <section
            className={`${
              mobileView === 'chat' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0 h-full bg-[#F6F1E7]/75 overflow-hidden`}
          >
            {activeChat ? (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-[#E8E0D5] px-4 sm:px-6 py-3 bg-white shrink-0">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileView('list')}
                      aria-label="Kembali ke daftar chat"
                      className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] text-[#261B19]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleSidebar}
                      aria-label="Buka navigasi"
                      className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19]"
                    >
                      <Menu className="h-4 w-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm sm:text-base font-extrabold text-[#261B19] truncate">
                          {activeChat.pencari_name || `Pencari #${activeChat.user_id}`} &amp;{' '}
                          {activeChat.owner_name || `Pemilik #${activeChat.owner_id}`}
                        </p>
                      </div>
                      <Link
                        href={`/kost/${buildKostSlug({ id: activeChat.kost_id, name: activeChat.nama_kost || 'kost' })}`}
                        className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#790F13] hover:underline"
                      >
                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{activeChat.nama_kost || `Kost #${activeChat.kost_id}`}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </Link>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#F0CECE] bg-[#FDF2F2] px-2.5 py-1 text-[10px] font-extrabold text-[#790F13]">
                      <ShieldCheck className="h-3 w-3" />
                      Read-Only
                    </span>
                    <button
                      type="button"
                      onClick={() => openChatMessages(activeChat)}
                      disabled={loadingMsgs}
                      aria-label="Muat ulang isi chat"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D8CEBF] bg-white text-[#5C4E4B] hover:bg-[#F6F2EA] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${loadingMsgs ? 'animate-spin text-[#790F13]' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5">
                  <div className="mx-auto w-full max-w-3xl h-full">
                    {loadingMsgs ? (
                      <LoadingSpinner label="Memuat riwayat pesan..." />
                    ) : messages.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-sm text-[#6A5D5A]">
                        Tidak ada pesan dalam ruang percakapan ini.
                      </div>
                    ) : (
                      <div>
                        {messages.map((m, idx) => {
                          const prev = idx > 0 ? messages[idx - 1] : null;
                          const currDay = getDayKey(m.created_at);
                          const prevDay = prev ? getDayKey(prev.created_at) : null;
                          const showDateDivider = idx === 0 || currDay !== prevDay;
                          const sameSender =
                            !showDateDivider && prev && String(prev.sender_id) === String(m.sender_id);
                          const isOwnerSender = String(m.sender_id) === String(activeChat.owner_id);
                          const senderName = isOwnerSender
                            ? `${activeChat.owner_name || `Pemilik #${m.sender_id}`} (Pemilik)`
                            : `${activeChat.pencari_name || `Pencari #${m.sender_id}`} (Pencari)`;
                          return (
                            <React.Fragment key={m.id}>
                              {showDateDivider && (
                                <div className="my-5 flex justify-center first:mt-0">
                                  <span className="rounded-full border border-[#E8E0D5] bg-white px-3.5 py-1 text-[11px] font-bold text-[#5C4E4B] shadow-sm">
                                    {formatDayGroup(m.created_at)}
                                  </span>
                                </div>
                              )}
                              <div
                                className={`flex flex-col ${isOwnerSender ? 'items-end' : 'items-start'} ${
                                  idx === 0 || showDateDivider ? '' : sameSender ? 'mt-1' : 'mt-3.5'
                                }`}
                              >
                                {!sameSender && (
                                  <span className="mb-1 px-1 text-[11px] font-bold text-[#5C4E4B]">
                                    {senderName}
                                  </span>
                                )}
                                <div
                                  className={`max-w-[85%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words shadow-sm ${
                                    isOwnerSender
                                      ? 'bg-[#FDF2F2] border border-[#F0CECE] text-[#261B19] rounded-br-sm'
                                      : 'bg-white border border-[#E8E0D5] text-[#261B19] rounded-bl-sm'
                                  }`}
                                >
                                  <ChatMessageContent
                                    message={m.message}
                                    onOpenImage={(url) => setLightboxImageUrl(url)}
                                  />
                                  <p className="mt-1 text-[10px] text-right text-[#6A5D5A] tabular-nums">
                                    {formatClockOrDate(m.created_at) || formatDateId(m.created_at, true)}
                                  </p>
                                </div>
                              </div>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-[#E8E0D5] bg-white px-5 py-3 text-xs text-[#5C4E4B] flex items-center justify-between shrink-0">
                  <span>Inspeksi bersifat read-only — tercatat pada audit pengawasan admin.</span>
                  <span className="font-bold tabular-nums">{messages.length} pesan</span>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#6A5D5A]">
                Pilih ruang percakapan di sebelah kiri untuk menginspeksi pesan.
              </div>
            )}
          </section>
        </div>
      )}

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
