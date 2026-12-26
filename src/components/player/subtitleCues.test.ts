import { describe, expect, it } from 'vitest';
import { activeSubtitleText, parseHlsSubtitleTracks, parseSubtitleCues } from './subtitleCues';

describe('subtitle cue parsing and timing', () => {
  it('parses WebVTT cue times and displays only the cue active at playback time', () => {
    const cues = parseSubtitleCues('WEBVTT\n\nintro\n00:00:02.000 --> 00:00:04.500 align:start\nHello <i>there</i>\n\n00:00:05.000 --> 00:00:06.000\nGoodbye');
    expect(cues).toEqual([
      { start: 2, end: 4.5, text: 'Hello there' },
      { start: 5, end: 6, text: 'Goodbye' },
    ]);
    expect(activeSubtitleText(cues, 3)).toEqual(['Hello there']);
    expect(activeSubtitleText(cues, 4.5)).toEqual([]);
  });

  it('parses SubRip timestamps and ignores blocks without valid timed cues', () => {
    const cues = parseSubtitleCues('1\n00:01:02,250 --> 00:01:04,500\nA &amp; B\n\nnot a cue');
    expect(cues).toEqual([{ start: 62.25, end: 64.5, text: 'A & B' }]);
  });

  it('extracts only subtitle renditions from the selected stream playlist', () => {
    const tracks = parseHlsSubtitleTracks(`#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Japanese",URI="audio.m3u8"
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",LANGUAGE="en",URI="/api/hls?url=icarus-en.vtt"
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="日本語",LANGUAGE="ja",URI="/api/hls?url=ja.m3u8"`,
    'https://pokayori.example/api/hls?url=stream.m3u8');
    expect(tracks).toEqual([
      { src: '/api/hls?url=icarus-en.vtt', label: 'English', language: 'en' },
      { src: '/api/hls?url=ja.m3u8', label: '日本語', language: 'ja' },
    ]);
  });
});
