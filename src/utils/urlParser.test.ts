import { describe, it, expect } from 'vitest';
import { parseVideoUrl } from './urlParser';

describe('Universal Video URL Parser', () => {
  it('parses standard YouTube watch URLs', () => {
    const res = parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(res.platform).toBe('youtube');
    expect(res.isValid).toBe(true);
    expect(res.videoId).toBe('dQw4w9WgXcQ');
    expect(res.isEmbedOnly).toBe(true);
    expect(res.embedUrl).toContain('youtube.com/embed/dQw4w9WgXcQ');
  });

  it('parses YouTube Shorts URLs', () => {
    const res = parseVideoUrl('https://www.youtube.com/shorts/3n79h1rN8-A');
    expect(res.platform).toBe('youtube');
    expect(res.isValid).toBe(true);
    expect(res.videoId).toBe('3n79h1rN8-A');
  });

  it('parses youtu.be shortlinks', () => {
    const res = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=45s');
    expect(res.platform).toBe('youtube');
    expect(res.videoId).toBe('dQw4w9WgXcQ');
    expect(res.initialTimestamp).toBe(45);
  });

  it('parses TikTok video URLs', () => {
    const res = parseVideoUrl('https://www.tiktok.com/@cat_funnyvideos88/video/7688276663443983647?lang=en');
    expect(res.platform).toBe('tiktok');
    expect(res.isValid).toBe(true);
    expect(res.videoId).toBe('7688276663443983647');
    expect(res.isEmbedOnly).toBe(true);
    expect(res.embedUrl).toBe('https://www.tiktok.com/player/v1/7688276663443983647');
  });

  it('parses TikTok mobile and short links', () => {
    const mobile = parseVideoUrl('https://m.tiktok.com/v/7688276663443983647.html');
    expect(mobile.platform).toBe('tiktok');
    expect(mobile.isValid).toBe(true);
    expect(mobile.videoId).toBe('7688276663443983647');

    const shortVm = parseVideoUrl('https://vm.tiktok.com/ZM8abc123/');
    expect(shortVm.platform).toBe('tiktok');
    expect(shortVm.isValid).toBe(true);
    expect(shortVm.isEmbedOnly).toBe(true);

    const shortT = parseVideoUrl('https://www.tiktok.com/t/ZP8abc123/');
    expect(shortT.platform).toBe('tiktok');
    expect(shortT.isValid).toBe(true);
  });

  it('parses Instagram Reel links', () => {
    const res = parseVideoUrl('https://www.instagram.com/reel/C-xyz12345/');
    expect(res.platform).toBe('instagram');
    expect(res.isValid).toBe(true);
    expect(res.videoId).toBe('C-xyz12345');
    expect(res.isEmbedOnly).toBe(true);
  });

  it('parses Facebook video links', () => {
    const res = parseVideoUrl('https://www.facebook.com/watch/?v=1234567890');
    expect(res.platform).toBe('facebook');
    expect(res.isValid).toBe(true);
    expect(res.isEmbedOnly).toBe(true);
  });

  it('parses X/Twitter, Vimeo, Reddit, Twitch, and Dailymotion links', () => {
    const xRes = parseVideoUrl('https://x.com/user/status/1823456789012345678');
    expect(xRes.platform).toBe('twitter');
    expect(xRes.isValid).toBe(true);
    expect(xRes.videoId).toBe('1823456789012345678');

    const vimeoRes = parseVideoUrl('https://vimeo.com/76979871');
    expect(vimeoRes.platform).toBe('vimeo');
    expect(vimeoRes.isValid).toBe(true);
    expect(vimeoRes.embedUrl).toBe('https://player.vimeo.com/video/76979871');

    const redditRes = parseVideoUrl('https://www.reddit.com/r/cats/comments/abc123/funny_cat/');
    expect(redditRes.platform).toBe('reddit');
    expect(redditRes.isValid).toBe(true);

    const twitchRes = parseVideoUrl('https://www.twitch.tv/videos/123456789');
    expect(twitchRes.platform).toBe('twitch');
    expect(twitchRes.isValid).toBe(true);

    const dmRes = parseVideoUrl('https://www.dailymotion.com/video/x8abcde');
    expect(dmRes.platform).toBe('dailymotion');
    expect(dmRes.isValid).toBe(true);
    expect(dmRes.videoId).toBe('x8abcde');
  });

  it('parses direct MP4 media links', () => {
    const res = parseVideoUrl('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4');
    expect(res.platform).toBe('direct_url');
    expect(res.isValid).toBe(true);
    expect(res.isEmbedOnly).toBe(false);
    expect(res.directUrl).toBe('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4');
  });

  it('handles empty or invalid inputs gracefully', () => {
    const emptyRes = parseVideoUrl('');
    expect(emptyRes.isValid).toBe(false);
    expect(emptyRes.platform).toBe('unknown');

    const invalidRes = parseVideoUrl('not-a-valid-url');
    expect(invalidRes.isValid).toBe(false);

    const genericWebpage = parseVideoUrl('https://example.com/some/article');
    expect(genericWebpage.isValid).toBe(false);
    expect(genericWebpage.platform).toBe('unknown');
  });
});
