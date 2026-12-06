export interface ParsedChatMedia {
  mediaType: 'image' | 'video' | null;
  mediaUrl: string | null;
  caption: string;
  previewText: string;
}

const CHAT_MEDIA_RE = /^\[\[media:(image|video)\|([^\]\s]+)\]\](?:\r?\n([\s\S]*))?$/;

export function encodeChatMediaMessage(
  mediaType: 'image' | 'video',
  mediaUrl: string,
  caption?: string
): string {
  const cleanUrl = mediaUrl.trim();
  const cleanCaption = (caption || '').trim();
  return cleanCaption
    ? `[[media:${mediaType}|${cleanUrl}]]\n${cleanCaption}`
    : `[[media:${mediaType}|${cleanUrl}]]`;
}

export function parseChatMediaMessage(raw?: string | null): ParsedChatMedia {
  const text = (raw || '').trim();
  if (!text) {
    return { mediaType: null, mediaUrl: null, caption: '', previewText: '' };
  }

  const match = text.match(CHAT_MEDIA_RE);
  if (match) {
    const mediaType = match[1] === 'video' ? 'video' : 'image';
    const candidateUrl = match[2].trim();
    const caption = (match[3] || '').trim();
    if (/^(https?:\/\/|\/)/i.test(candidateUrl)) {
      const prefix = mediaType === 'video' ? '[Video]' : '[Foto]';
      return {
        mediaType,
        mediaUrl: candidateUrl,
        caption,
        previewText: caption ? `${prefix} ${caption}` : prefix,
      };
    }
  }

  return {
    mediaType: null,
    mediaUrl: null,
    caption: text,
    previewText: text,
  };
}
