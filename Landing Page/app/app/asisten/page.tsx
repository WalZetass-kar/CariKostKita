'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Send, MapPin, ArrowRight, Bot, User, ShieldCheck, Menu } from 'lucide-react';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { buildKostSlug, formatRupiah } from '@/lib/slug';
import { useAuth } from '@/components/providers/AppProviders';
import { usePortalDrawer } from '@/components/layout/PortalShell';

interface AssistantKostItem {
  id: number;
  name?: string;
  nama_kost?: string;
  address?: string;
  alamat?: string;
  gender_type?: string;
  tipe_kost?: string;
  price_min?: number;
  harga?: number;
  distance_km?: number | null;
}

interface AssistantSearchResponse {
  engine: string;
  intent?: string;
  summary_text: string;
  parsed_filters?: Record<string, unknown>;
  campus?: string | null;
  total_found: number;
  items: AssistantKostItem[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  chips?: string[];
  items?: AssistantKostItem[];
}

const QUICK_PROMPTS = [
  'Cari kost putri dekat LP3I Pekanbaru di bawah 850rb yang ada WiFi',
  'Kost campur dekat UNRI Panam yang ada AC dan kamar mandi dalam',
  'Kontrakan mahasiswa dekat UIR Marpoyan di bawah 2jt',
  'Kost putra tersedia dekat PCR Rumbai maksimal 700rb',
];

function buildFilterChips(parsed: Record<string, unknown> | undefined): string[] {
  if (!parsed) return [];
  const chips: string[] = [];
  if (parsed.tipe_kost) chips.push(`Tipe ${String(parsed.tipe_kost)}`);
  if (parsed.campus_id) chips.push(`Dekat ${String(parsed.campus_id)}`);
  else if (parsed.location_query) chips.push(`Area ${String(parsed.location_query)}`);
  else if (parsed.kecamatan) chips.push(`Area ${String(parsed.kecamatan)}`);
  if (parsed.harga_max) chips.push(`<= ${formatRupiah(Number(parsed.harga_max))}`);
  if (Array.isArray(parsed.fasilitas)) {
    for (const f of parsed.fasilitas.slice(0, 3)) chips.push(String(f));
  }
  return chips;
}

export default function DashboardAsistenAiPage() {
  const { user } = useAuth();
  const { toggleSidebar } = usePortalDrawer();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Halo ${user?.nama || 'Sobat Kost'}! Saya Asisten AI CariKostKita. Tulis kriteria kost yang Anda cari dengan kalimat biasa — hasil langsung diambil dari database kost nyata.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  const scrollMessagesToBottom = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const nextHistory = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-6)
      .map((m) => {
        if (m.role === 'assistant' && m.items && m.items.length > 0) {
          const itemLine = m.items
            .slice(0, 5)
            .map((k, idx) => {
              const title = k.name || k.nama_kost || `Kost #${k.id}`;
              const price = Number(k.price_min ?? k.harga ?? 0);
              return `${idx + 1}. ${title} (${price > 0 ? formatRupiah(price) : 'hubungi'})`;
            })
            .join('; ');
          return {
            role: m.role,
            text: `${m.text}\n[Daftar kost sebelumnya: ${itemLine}]`.slice(0, 950),
          };
        }
        return { role: m.role, text: m.text.slice(0, 950) };
      });

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setTimeout(scrollMessagesToBottom, 50);

    try {
      const json = await bffFetch<AssistantSearchResponse>('/api/bff/api/v1/assistant/search', {
        method: 'POST',
        body: JSON.stringify({ message: clean.slice(0, 400), history: nextHistory }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: json.summary_text || 'Berikut hasil pencarian yang cocok.',
          chips: json.intent === 'chat' ? [] : buildFilterChips(json.parsed_filters),
          items: Array.isArray(json.items) ? json.items : [],
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof ApiClientError && err.status === 429
          ? 'Batas permintaan tercapai (maks. 12 pertanyaan/menit). Tunggu sebentar lalu coba lagi.'
          : err instanceof ApiClientError
            ? err.message
            : 'Gagal terhubung ke server asisten AI. Coba lagi sebentar.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(scrollMessagesToBottom, 80);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3 sm:p-5 lg:p-6 max-w-6xl w-full mx-auto gap-3">
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E8E0D5] bg-white px-3.5 py-3 sm:px-5 sm:py-3.5 shadow-sm">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Buka atau tutup sidebar navigasi"
            className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-[#E8C589] shadow-sm">
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-[#261B19] truncate">
                Asisten AI Pencarian Kost
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="h-3 w-3" />
                Terproteksi · Maks 12/mnt
              </span>
            </div>
            <p className="hidden sm:block text-xs text-[#5C4E4B]">
              Terintegrasi dengan akun dashboard Anda dan katalog database kost Pekanbaru.
            </p>
          </div>
        </div>
        <Link
          href="/app/cari"
          className="inline-flex h-9 sm:h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
        >
          <span className="hidden sm:inline">Filter Peta Lengkap</span>
          <span className="sm:hidden">Peta</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </header>

      {/* Prompt Cepat */}
      <div className="shrink-0 flex items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendMessage(q)}
            disabled={loading}
            className="shrink-0 whitespace-nowrap sm:whitespace-normal rounded-full border border-[#D8CEBF] bg-white px-3 py-1.5 text-xs font-semibold text-[#5C4E4B] hover:border-[#790F13] hover:bg-[#FDF2F2] hover:text-[#790F13] transition disabled:opacity-50 text-left"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Ruang Chat Fixed Viewport + Scroll Internal */}
      <section className="flex-1 min-h-0 flex flex-col rounded-2xl border border-[#E8E0D5] bg-white shadow-sm overflow-hidden">
        <div
          ref={messagesContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                {!isUser && (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] border border-[#790F13]/20 text-[#790F13]">
                    <Bot className="h-4 w-4" />
                  </span>
                )}

                <div className={`max-w-[88%] space-y-2.5 ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-[#790F13] text-white font-medium'
                        : msg.isError
                          ? 'bg-amber-50 border border-amber-200 text-amber-900 font-semibold'
                          : 'bg-[#FCFAF5] border border-[#E8E0D5] text-[#261B19]'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                    {msg.chips && msg.chips.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {msg.chips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-lg border border-[#790F13]/20 bg-white px-2.5 py-0.5 text-xs font-bold text-[#790F13]"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {msg.items && msg.items.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {msg.items.map((kost) => {
                        const title = kost.name || kost.nama_kost || `Kost #${kost.id}`;
                        const addr = kost.address || kost.alamat || 'Pekanbaru';
                        const price = Number(kost.price_min ?? kost.harga ?? 0);
                        const slug = buildKostSlug({ id: kost.id, name: title, nama_kost: title });
                        return (
                          <Link
                            key={kost.id}
                            href={`/app/kost/${slug}`}
                            className="rounded-xl border border-[#E8E0D5] bg-white p-3.5 hover:border-[#790F13] hover:shadow-sm transition flex flex-col justify-between gap-2"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-md bg-[#FDF2F2] px-2 py-0.5 text-xs font-extrabold text-[#790F13]">
                                  {kost.gender_type || kost.tipe_kost || 'CAMPUR'}
                                </span>
                                {kost.distance_km !== null && kost.distance_km !== undefined && (
                                  <span className="text-xs font-bold text-[#5C4E4B]">
                                    {kost.distance_km} km
                                  </span>
                                )}
                              </div>
                              <h2 className="mt-1.5 text-sm font-extrabold text-[#261B19] line-clamp-1">
                                {title}
                              </h2>
                              <p className="mt-0.5 flex items-start gap-1 text-xs text-[#6A5D5A] line-clamp-1">
                                <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#790F13]" />
                                <span>{addr}</span>
                              </p>
                            </div>
                            <p className="text-sm font-extrabold text-[#790F13] tabular-nums">
                              {price > 0 ? `${formatRupiah(price)}/bln` : 'Hubungi Pemilik'}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {isUser && (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-white">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#5C4E4B]">
              <Bot className="h-4 w-4 text-[#790F13] animate-pulse" />
              <span>Mencocokkan kriteria dengan database kost...</span>
            </div>
          )}
        </div>

        {/* Input Chat Selalu Menempel di Bawah */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="shrink-0 flex gap-2 border-t border-[#E8E0D5] bg-[#FCFAF5]/80 p-2.5 sm:p-3"
        >
          <input
            type="text"
            maxLength={400}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Contoh: Cari kost putri dekat LP3I di bawah 850rb..."
            className="flex-1 rounded-xl border border-[#D8CEBF] bg-white px-3.5 py-2.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 2}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#790F13] px-4 sm:px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </section>
    </div>
  );
}
