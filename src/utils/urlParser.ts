import { SourcePlatform } from '../types';

export interface ParsedUrlInfo {
  platform: SourcePlatform;
  isValid: boolean;
  videoId?: string;
  embedUrl?: string;
  directUrl?: string;
  initialTimestamp?: number; // parsed from ?t= or #t=
  title: string;
  isEmbedOnly: boolean;
  statusNote: string;
  badgeLabel: string;
}

/**
 * Parses timestamp from URL parameters like ?t=1m30s, ?t=90, ?start=90
 */
function parseUrlTimestamp(param: string | null): number | undefined {
  if (!param) return undefined;
  // If pure number: 90 -> 90
  if (/^\d+$/.test(param)) {
    return parseInt(param, 10);
  }
  // If 1h20m30s or 1m30s or 90s
  let total = 0;
  const hMatch = param.match(/(\d+)h/i);
  const mMatch = param.match(/(\d+)m/i);
  const sMatch = param.match(/(\d+)s/i);

  if (hMatch) total += parseInt(hMatch[1], 10) * 3600;
  if (mMatch) total += parseInt(mMatch[1], 10) * 60;
  if (sMatch) total += parseInt(sMatch[1], 10);

  return total > 0 ? total : undefined;
}

export function parseVideoUrl(input: string): ParsedUrlInfo {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      platform: 'unknown' as SourcePlatform,
      isValid: false,
      title: 'Empty URL',
      isEmbedOnly: false,
      statusNote: 'Please enter a video URL or upload a local file.',
      badgeLabel: 'Empty',
    };
  }

  try {
    const url = new URL(trimmed);
    const hostname = url.hostname.toLowerCase();
    const pathname = url.pathname;

    // 1. YouTube
    if (
      hostname.includes('youtube.com') ||
      hostname.includes('youtu.be') ||
      hostname.includes('youtube-nocookie.com')
    ) {
      let videoId = '';
      const tParam = url.searchParams.get('t') || url.searchParams.get('start');
      const initialTimestamp = parseUrlTimestamp(tParam);

      if (hostname.includes('youtu.be')) {
        // youtu.be/VIDEO_ID
        videoId = pathname.replace('/', '').split('/')[0];
      } else if (pathname.includes('/shorts/')) {
        // youtube.com/shorts/VIDEO_ID
        videoId = pathname.split('/shorts/')[1].split('/')[0];
      } else if (pathname.includes('/embed/')) {
        // youtube.com/embed/VIDEO_ID
        videoId = pathname.split('/embed/')[1].split('/')[0];
      } else if (pathname.includes('/live/')) {
        // youtube.com/live/VIDEO_ID
        videoId = pathname.split('/live/')[1].split('/')[0];
      } else {
        // youtube.com/watch?v=VIDEO_ID
        videoId = url.searchParams.get('v') || '';
      }

      // Clean videoId
      videoId = videoId.split('?')[0].split('&')[0];

      if (videoId && videoId.length >= 5) {
        const embedUrl = `https://www.youtube.com/embed/${videoId}?enablejsapi=1&autoplay=0&rel=0`;
        return {
          platform: 'youtube',
          isValid: true,
          videoId,
          embedUrl,
          initialTimestamp,
          title: `YouTube: ${videoId}`,
          isEmbedOnly: true,
          statusNote: 'YouTube video identified. Interactive player and exact timeframe clipping active.',
          badgeLabel: 'YouTube',
        };
      }
    }

    // 2. TikTok
    if (hostname.includes('tiktok.com')) {
      let videoId = '';

      // Match /@user/video/1234567890, /@user/photo/1234567890, /video/1234567890, /v/1234567890.html, /embed/v2/1234567890, /player/v1/1234567890
      const idMatch =
        pathname.match(/\/(?:video|photo)\/(\d+)/) ||
        pathname.match(/\/v\/(\d+)/) ||
        pathname.match(/\/(?:embed\/v2|player\/v1)\/(\d+)/);

      if (idMatch) {
        videoId = idMatch[1];
      }

      const isShortLink =
        hostname.startsWith('vm.') ||
        hostname.startsWith('vt.') ||
        pathname.startsWith('/t/');

      if (videoId || isShortLink) {
        const embedUrl = videoId
          ? `https://www.tiktok.com/player/v1/${videoId}`
          : undefined;
        return {
          platform: 'tiktok',
          isValid: true,
          videoId: videoId || undefined,
          embedUrl,
          title: videoId ? `TikTok: ${videoId}` : 'TikTok Video',
          isEmbedOnly: true,
          statusNote: 'TikTok video identified. Embedded preview and direct timeframe clipping active.',
          badgeLabel: 'TikTok',
        };
      }
    }

    // 3. Instagram
    if (hostname.includes('instagram.com')) {
      // /reel/CODE/, /reels/CODE/, /p/CODE/, /tv/CODE/
      const match = pathname.match(/\/(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/);
      if (match) {
        const code = match[2];
        const embedUrl = `https://www.instagram.com/reel/${code}/embed`;
        return {
          platform: 'instagram',
          isValid: true,
          videoId: code,
          embedUrl,
          title: `Instagram: ${code}`,
          isEmbedOnly: true,
          statusNote: 'Instagram video identified. Preview, clipping, and full video download active.',
          badgeLabel: 'Instagram',
        };
      }
    }

    // 4. Facebook
    if (
      hostname.includes('facebook.com') ||
      hostname.includes('fb.watch')
    ) {
      return {
        platform: 'facebook',
        isValid: true,
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(trimmed)}&show_text=0`,
        title: `Facebook Video`,
        isEmbedOnly: true,
        statusNote: 'Facebook video recognized. Preview, clipping, and full video download active.',
        badgeLabel: 'Facebook',
      };
    }

    // 5. X / Twitter
    if (
      hostname === 'x.com' ||
      hostname.endsWith('.x.com') ||
      hostname === 'twitter.com' ||
      hostname.endsWith('.twitter.com')
    ) {
      const match = pathname.match(/\/status\/(\d+)/);
      if (match) {
        const tweetId = match[1];
        return {
          platform: 'twitter',
          isValid: true,
          videoId: tweetId,
          title: `X Video: ${tweetId}`,
          isEmbedOnly: true,
          statusNote: 'X/Twitter video identified. Direct clipping and full video download active.',
          badgeLabel: 'X / Twitter',
        };
      }
    }

    // 6. Vimeo
    if (hostname.includes('vimeo.com')) {
      const match = pathname.match(/\/(\d+)/);
      if (match) {
        const videoId = match[1];
        return {
          platform: 'vimeo',
          isValid: true,
          videoId,
          embedUrl: `https://player.vimeo.com/video/${videoId}`,
          title: `Vimeo: ${videoId}`,
          isEmbedOnly: true,
          statusNote: 'Vimeo video identified. Preview, clipping, and full video download active.',
          badgeLabel: 'Vimeo',
        };
      }
    }

    // 7. Reddit
    if (hostname.includes('reddit.com') || hostname === 'v.redd.it' || hostname === 'redd.it') {
      return {
        platform: 'reddit',
        isValid: true,
        title: 'Reddit Video',
        isEmbedOnly: true,
        statusNote: 'Reddit video identified. Direct clipping and full video download active.',
        badgeLabel: 'Reddit',
      };
    }

    // 8. Twitch
    if (hostname.includes('twitch.tv')) {
      return {
        platform: 'twitch',
        isValid: true,
        title: 'Twitch Video',
        isEmbedOnly: true,
        statusNote: 'Twitch video identified. Direct clipping and full video download active.',
        badgeLabel: 'Twitch',
      };
    }

    // 9. Dailymotion
    if (hostname.includes('dailymotion.com') || hostname === 'dai.ly') {
      const match = pathname.match(/\/video\/([a-zA-Z0-9]+)/) || (hostname === 'dai.ly' ? pathname.match(/\/([a-zA-Z0-9]+)/) : null);
      const videoId = match ? match[1] : undefined;
      return {
        platform: 'dailymotion',
        isValid: true,
        videoId,
        embedUrl: videoId ? `https://www.dailymotion.com/embed/video/${videoId}` : undefined,
        title: videoId ? `Dailymotion: ${videoId}` : 'Dailymotion Video',
        isEmbedOnly: true,
        statusNote: 'Dailymotion video identified. Preview, clipping, and full video download active.',
        badgeLabel: 'Dailymotion',
      };
    }

    // 10. Direct video media file
    const isDirectMedia = /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(pathname) ||
                          /\.(mp4|webm|ogg|mov|m4v)/i.test(url.search);
    if (isDirectMedia) {
      const fileName = pathname.split('/').pop()?.split('?')[0] || 'Remote Media';
      return {
        platform: 'direct_url',
        isValid: true,
        directUrl: trimmed,
        title: decodeURIComponent(fileName),
        isEmbedOnly: false,
        statusNote: 'Direct media stream detected. Full local processing and clipping available.',
        badgeLabel: 'Direct Stream',
      };
    }

    return {
      platform: 'unknown' as SourcePlatform,
      isValid: false,
      title: 'Unrecognized URL',
      isEmbedOnly: false,
      statusNote: 'The URL provided does not match supported YouTube, TikTok, Instagram, Facebook, X/Twitter, Vimeo, Reddit, Twitch, Dailymotion, or direct video patterns.',
      badgeLabel: 'Unsupported',
    };
  } catch (err) {
    return {
      platform: 'unknown' as SourcePlatform,
      isValid: false,
      title: 'Invalid URL Format',
      isEmbedOnly: false,
      statusNote: 'Please enter a valid HTTP or HTTPS video URL.',
      badgeLabel: 'Invalid',
    };
  }
}
