package com.carikostkita.util;

import android.text.TextUtils;
import com.carikostkita.BuildConfig;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Codec bersama untuk pesan foto dan video di tab chat agar kompatibel
 * antara aplikasi Android, Web Portal, dan FastAPI backend.
 */
public final class ChatMediaUtil {

    private static final Pattern MEDIA_PATTERN = Pattern.compile(
            "^\\[\\[media:(image|video)\\|([^\\]\\s]+)\\]\\](?:\\r?\\n([\\s\\S]*))?$"
    );

    private ChatMediaUtil() {}

    public static final class ParsedMedia {
        public final String mediaType; // "image", "video", atau null
        public final String mediaUrl;  // URL absolut siap muat, atau null
        public final String caption;
        public final String previewText;

        public ParsedMedia(String mediaType, String mediaUrl, String caption, String previewText) {
            this.mediaType = mediaType;
            this.mediaUrl = mediaUrl;
            this.caption = caption != null ? caption : "";
            this.previewText = previewText != null ? previewText : "";
        }

        public boolean hasMedia() {
            return !TextUtils.isEmpty(mediaType) && !TextUtils.isEmpty(mediaUrl);
        }

        public boolean isVideo() {
            return "video".equals(mediaType) && hasMedia();
        }

        public boolean isImage() {
            return "image".equals(mediaType) && hasMedia();
        }
    }

    public static String encode(String mediaType, String mediaUrl, String caption) {
        String safeType = "video".equalsIgnoreCase(mediaType) ? "video" : "image";
        String cleanUrl = mediaUrl != null ? mediaUrl.trim() : "";
        String cleanCaption = caption != null ? caption.trim() : "";
        if (cleanCaption.isEmpty()) {
            return "[[media:" + safeType + "|" + cleanUrl + "]]";
        }
        return "[[media:" + safeType + "|" + cleanUrl + "]]\n" + cleanCaption;
    }

    public static ParsedMedia parse(String rawMessage) {
        String text = rawMessage != null ? rawMessage.trim() : "";
        if (text.isEmpty()) {
            return new ParsedMedia(null, null, "", "");
        }

        Matcher matcher = MEDIA_PATTERN.matcher(text);
        if (matcher.matches()) {
            String type = "video".equals(matcher.group(1)) ? "video" : "image";
            String rawUrl = matcher.group(2) != null ? matcher.group(2).trim() : "";
            String caption = matcher.group(3) != null ? matcher.group(3).trim() : "";
            if (rawUrl.matches("^(?i)(https?://|/).*")) {
                String resolvedUrl = resolveUrl(rawUrl);
                String prefix = "video".equals(type) ? "[Video]" : "[Foto]";
                String preview = caption.isEmpty() ? prefix : (prefix + " " + caption);
                return new ParsedMedia(type, resolvedUrl, caption, preview);
            }
        }

        return new ParsedMedia(null, null, text, text);
    }

    public static String resolveUrl(String rawUrl) {
        if (rawUrl == null) return "";
        String trimmed = rawUrl.trim();
        if (trimmed.startsWith("/")) {
            String base = BuildConfig.API_BASE_URL != null
                    ? BuildConfig.API_BASE_URL.replaceAll("/+$", "")
                    : "";
            return base + trimmed;
        }
        return trimmed;
    }
}
