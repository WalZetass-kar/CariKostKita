'use client';

import React from 'react';
import { PlayCircle } from 'lucide-react';
import { normalizeMediaUrl } from '@/lib/slug';
import { parseChatMediaMessage } from '@/lib/chat-media';

export function ChatMessageContent({
  message,
  onOpenImage,
}: {
  message: string;
  onOpenImage?: (url: string) => void;
}) {
  const parsed = parseChatMediaMessage(message);
  const resolvedUrl = parsed.mediaUrl ? normalizeMediaUrl(parsed.mediaUrl) : null;

  if (!parsed.mediaType || !resolvedUrl) {
    return <p className="whitespace-pre-wrap">{message}</p>;
  }

  return (
    <div className="space-y-2">
      {parsed.mediaType === 'image' ? (
        <button
          type="button"
          onClick={() => onOpenImage?.(resolvedUrl)}
          className="block w-full overflow-hidden rounded-xl border border-black/10 bg-black/5 text-left focus:outline-none focus:ring-2 focus:ring-[#E8C589]"
          title="Perbesar foto"
        >
          <img
            src={resolvedUrl}
            alt={parsed.caption || 'Foto lampiran chat'}
            loading="lazy"
            className="max-h-72 w-full object-cover transition hover:opacity-95"
          />
        </button>
      ) : (
        <div className="overflow-hidden rounded-xl border border-black/15 bg-black">
          <video
            src={resolvedUrl}
            controls
            playsInline
            preload="metadata"
            className="max-h-72 w-full bg-black"
          />
          <div className="flex items-center gap-1.5 bg-black/80 px-2.5 py-1 text-[10px] font-semibold text-white/85">
            <PlayCircle className="h-3 w-3 shrink-0" />
            <span>Video lampiran</span>
          </div>
        </div>
      )}
      {parsed.caption && <p className="whitespace-pre-wrap">{parsed.caption}</p>}
    </div>
  );
}
