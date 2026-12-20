import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {CURATED_STORIES} from '@/data/curatedCatalog';
import {StoryPlayer} from './StoryPlayer';
import {EpisodePicker} from './EpisodePicker';
import {ChapterReader} from '../reader/ChapterReader';
import {ThemeProvider} from '../layout/ThemeProvider';
import {ThemeSwitcher} from '../layout/ThemeSwitcher';
import {anilistId,bingeApiUrl,providerId,embedUrl,vidNestUrl} from '@/lib/media/providers';

vi.mock('next/navigation', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/navigation')>(),
  useRouter: () => ({ push: vi.fn() }),
}));

beforeEach(()=>{vi.stubGlobal("fetch",vi.fn(()=>new Promise(()=>{}))); vi.stubGlobal("scrollTo",vi.fn());});
afterEach(()=>{vi.unstubAllGlobals();localStorage.clear();document.documentElement.removeAttribute('data-theme');});

function choose(label: string, option: string) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByRole('option', { name: option }));
}

it('seeks Sadaharu only after trusted timing messages', () => {
  const story = { ...CURATED_STORIES[0], id: 'tmdb-movie-157336', mediaType: 'movie' as const,
    title: 'Interstellar', malId: null, genres: ['Sci-Fi', 'Drama'] };
  const { container } = render(<StoryPlayer story={story} />);
  const frame = container.querySelector('iframe')!;
  const player = frame.contentWindow!;
  const post = vi.spyOn(player, 'postMessage').mockImplementation(() => {});
  const send = (event: string, info: number, origin = 'https://bingeapi.st') =>
    fireEvent(window, new MessageEvent('message', { origin, source: player, data: { source: 'bingeapi_player', event, info } }));
  const forward = screen.getByRole('button', { name: 'Forward 5 seconds' });
  expect(forward.closest('.binge-player-frame')).toContainElement(frame);
  expect(forward).toBeDisabled();
  send('duration', 100, 'https://evil.example');
  send('time', 98);
  expect(forward).toBeDisabled();
  send('duration', 100);
  expect(forward).toBeEnabled();
  fireEvent.click(forward);
  expect(post).toHaveBeenLastCalledWith({ source: 'bingeapi_player_command', command: 'seek', value: 100 }, 'https://bingeapi.st');
  expect(screen.getByText('+5s')).toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(post).toHaveBeenLastCalledWith({ source: 'bingeapi_player_command', command: 'seek', value: 95 }, 'https://bingeapi.st');
  expect(screen.getByText('−5s')).toBeInTheDocument();
  post.mockClear();
  fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true });
  expect(post).not.toHaveBeenCalled();
  post.mockRestore();
});

it('switches Watch themes without replacing the playback frame', () => {
  const story = CURATED_STORIES.find(s => s.id === 'frieren-anime')!;
  const { container } = render(<ThemeProvider><ThemeSwitcher /><StoryPlayer story={story} /></ThemeProvider>);
  const frame = container.querySelector('.watch-player-frame');
  expect(frame).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText(/Switch to Warm Sepia theme/i));
  expect(document.documentElement.getAttribute('data-theme')).toBe('warm-sepia');
  fireEvent.click(screen.getByLabelText(/Switch to Sunlit Paper theme/i));
  expect(document.documentElement.getAttribute('data-theme')).toBe('sunlit-paper');
  expect(container.querySelector('.watch-player-frame')).toBe(frame);
});

it('keeps AniList IDs separate from MAL and maps TMDB episodes',()=>{
  expect(providerId({id:'anilist-anime-88',mediaType:'anime'})).toBeNull();
  expect(providerId({id:'anilist-anime-88',mediaType:'anime',malId:99})).toBe(99);
  expect(embedUrl('tv',123,2,3,false,true,0)).toBe('https://vidsrc.sh/embed/tv/123/2/3');
  expect(bingeApiUrl('movie',27205,1,1)).toBe('https://bingeapi.st/embed/movie/27205?autoplay=0&color=e59a52&bg=171310&title=0&pause_overlay=0&right_click=0');
  expect(bingeApiUrl('tv',1396,1,2)).toBe('https://bingeapi.st/embed/tv/1396/1/2?autoplay=0&color=e59a52&bg=171310&title=0&pause_overlay=0&right_click=0&episodes=0&next=0&autonext=0');
  expect(bingeApiUrl('movie',27205,1,1,{theme:'warm-sepia'})).toContain('color=e5a45b&bg=1d1712');
  expect(bingeApiUrl('movie',27205,1,1,{theme:'sunlit-paper'})).toContain('color=b85d19&bg=171310');
  expect(anilistId({id:'frieren-anime',mediaType:'anime'})).toBe(154587);
  expect(anilistId({id:'anilist-anime-123',mediaType:'anime'})).toBe(123);
  expect(vidNestUrl(154587,1,false)).toBe('https://vidnest.fun/anime/154587/1/sub');
});

it('switches the source and audio from the playback toolbar',()=>{
  const story = CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  render(<StoryPlayer story={story}/>);
  choose('Source', 'Gintoki');
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/mal/52991/1/sub');
  choose('Audio', 'Dub');
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/mal/52991/1/dub');
});

it('retains native audio and the episode when changing native sources', async () => {
  const story = CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  const request = vi.fn(async (url: string) => {
    if (!url.includes('/api/animepahe')) return Response.json(null);
    const source = url.includes('source=miruro') ? 'miruro' : 'anikoto';
    return Response.json({
      title: story.title,
      options: [
        { url: `https://media.example/${source}/sub.mp4`, label: 'Sub / 720p' },
        { url: `https://media.example/${source}/dub.mp4`, label: 'Dub / 720p' },
      ],
    });
  });
  vi.stubGlobal('fetch', request);
  const { container } = render(<StoryPlayer story={story} />);
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  await screen.findByLabelText('Audio');
  choose('Audio', 'Dub');
  await waitFor(() => expect(container.querySelector('video')?.src).toBe('https://media.example/anikoto/dub.mp4'));
  const video = container.querySelector('video');
  const calls = request.mock.calls.length;
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  fireEvent.click(screen.getByRole('button', { name: 'Cinema' }));
  expect(container.querySelector('video')).toBe(video);
  expect(request.mock.calls).toHaveLength(calls);
  choose('Source', 'Shinpachi');
  await waitFor(() => expect(container.querySelector('video')?.src).toBe('https://media.example/miruro/dub.mp4'));
  expect(screen.getByRole('button', { name: 'Episode 2' })).toHaveAttribute('aria-pressed', 'true');
  expect(request.mock.calls.some(([url]) => url.includes('episode=2') && url.includes('source=miruro'))).toBe(true);
});

it('opens the selected online chapter and remembers its ID',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(Response.json({list:[{id:'abc',label:'Ch. 1'}]}))
    .mockResolvedValueOnce(Response.json({pages:['https://example.org/1.jpg']})));
  render(<ChapterReader storyId="book" title="Book"/>);
  expect(await screen.findByAltText('Page 1')).toHaveAttribute('src','https://example.org/1.jpg');
  expect(localStorage.getItem('pokayori:chapter:book')).toBe('abc');
});

it('keeps the selected episode when automatic playback falls back to an embed',async()=>{
  const story = CURATED_STORIES.find(s=>s.id==='solo-leveling-anime')!;
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({error:'Title search: provider unavailable (503)'},{status:502})));
  render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByText('Other ways to watch'));
  expect(screen.getByRole('link',{name:/Watch episode 1 on Crunchyroll/i})).toHaveAttribute('href','https://www.crunchyroll.com/watch/G9DUEMW42/im-used-to-it');
  fireEvent.click(screen.getByLabelText('Episode 2'));
  expect(await screen.findByRole('link', { name: 'Watch episode 2 on Crunchyroll' })).toBeInTheDocument();
  expect(await screen.findByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/mal/52299/2/sub');
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  expect(await screen.findByRole('button', { name: 'Retry sources' })).toBeInTheDocument();
  choose('Source', 'Kagura');
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megavid.buzz/mal/52299/2/sub?autoplay=false');
});

it('reloads a blank player and switches sources without losing the selected episode',()=>{
  const story = CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  render(<StoryPlayer story={story}/>);
  choose('Source', 'Kagura');
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  const frame = screen.getByTitle(story.title);
  expect(frame.getAttribute('src')).toBe('https://megavid.buzz/mal/52991/2/sub?autoplay=false');
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  fireEvent.click(screen.getByText('Reload player'));
  expect(screen.getByTitle(story.title)).not.toBe(frame);
  choose('Source', 'Automatic');
  expect(screen.getByLabelText('Episode 2')).toHaveAttribute('aria-pressed','true');
});




it('opens the season without a failed iframe and advances files in episode order',()=>{
  vi.stubGlobal('URL', {createObjectURL:(f:File)=>'blob:'+f.name,revokeObjectURL:vi.fn()});
  const story=CURATED_STORIES.find(s=>s.id==='solo-leveling-anime')!;
  const {container,unmount}=render(<StoryPlayer story={story}/>);
  expect(container.querySelector('iframe')).toBeNull();
  fireEvent.click(screen.getByText('Other ways to watch'));
  const files=['S01E02.mp4','S01E01.mp4'].map(name=>new File([],name));
  fireEvent.change(screen.getByLabelText('Open season folder'),{target:{files}});
  expect(screen.getByText('S01E01.mp4')).toBeTruthy();
  fireEvent.ended(container.querySelector('video')!);
  expect(screen.getByText('S01E02.mp4')).toBeTruthy();
  unmount();
});



it('plays AnimePahe media in the shared picker and advances after playback',async()=>{
  const story=CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  const mock=vi.fn(async(url:string)=>Response.json(url.includes('/api/animepahe') ? {title:story.title,link:'https://animepahe.pw/play/example',
    options:[{url:'https://media.example/1.mp4',label:'720p'},{url:'https://kwik.si/e/example',label:'Backup'}]} : {}));
  vi.stubGlobal('fetch',mock);
  const {container}=render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  await waitFor(() => expect(container.querySelector('video')).toBeInTheDocument());
  const video=container.querySelector('video')!;
  expect(video.src).toBe('https://media.example/1.mp4');
  fireEvent.ended(video);
  expect(screen.getByLabelText('Episode 2')).toHaveAttribute('aria-pressed','true');
  await waitFor(() => expect(container.querySelector('video')).toBeInTheDocument());
  fireEvent.error(container.querySelector('video')!);
  expect(await screen.findByTitle(story.title)).toHaveAttribute('src','https://kwik.si/e/example');
});

it('handles a missing source without loading a failed embed or changing episode',async()=>{
  const story={...CURATED_STORIES[0],id:'anilist-anime-123',malId:null,totalUnits:4};
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json(null)));
  const {container}=render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByLabelText('Episode 2'));
  await screen.findByText('Retry sources');
  expect(container.querySelector('iframe')).toBeNull();
  expect(screen.getByLabelText('Episode 2')).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByText('Play with Gintoki'));
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/ani/123/2/sub');
});

it('recovers Frieren episode 2 on Sadaharu when Yorozuya returns 503',async()=>{
  const story=CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('source=binge') && url.includes('episode=2')
    ? Response.json({title:story.title,provider:'BingeAPI',options:[{url:'https://cdn.example/2.mp4',label:'subbed / 720p'}]})
    : Response.json({error:'Provider unavailable (503)'},{status:502})));
  const {container}=render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByLabelText('Episode 2'));
  await waitFor(() => expect(screen.getByLabelText('Source')).toHaveTextContent('Sadaharu'));
  expect(container.querySelector('video')?.src).toBe('https://cdn.example/2.mp4');
});
it('uses returned episode art, normalizes repeated prefixes, and shows missing images',async()=>{
  const story=CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('source=binge')
    ? Response.json({provider:'BingeAPI',options:[{url:'https://cdn.example/ep.mp4',label:'sub'}]})
    : Response.json(url.includes('/api/anime/episodes') ? {
      episodes: [{ number: 1, title: 'Episode 1: Episode 1: The End', image: 'https://example.org/ep1.jpg' }],
    } : null)));
  const {container}=render(<StoryPlayer story={story}/>);
  await waitFor(() => expect(screen.getByLabelText('Source')).toHaveTextContent('Sadaharu'));
  expect(container.querySelector('video')?.src).toBe('https://cdn.example/ep.mp4');
  expect(screen.getByRole('button', { name: 'Episode 1, The End' }).querySelector('img'))
    .toHaveAttribute('src', 'https://example.org/ep1.jpg');
  expect(screen.getByRole('img', { name: 'No image for episode 22' })).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Episode 22'));
  expect(screen.getByLabelText('Episode 22')).toHaveAttribute('aria-pressed','true');
  await waitFor(() => expect(screen.getByLabelText('Source')).toHaveTextContent('Sadaharu'));
});

it('defaults to Sadaharu for TV, loads TMDB episode metadata, and preserves iframe on Dim lights/Cinema',async()=>{
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/api/tmdb/tv')) {
      return Response.json({
        seasons: [
          { number: 1, name: 'Season 1', episodeCount: 7 },
          { number: 2, name: 'Season 2', episodeCount: 13 },
        ],
        episodes: url.includes('season=2') ? [
          { number: 1, name: 'Seven Thirty-Seven', runtime: 48, still: null, airDate: '2009-03-08' },
        ] : [
          { number: 1, name: 'Pilot', runtime: 58, still: 'https://image.tmdb.org/t/p/w500/ep1.jpg', airDate: '2008-01-20' },
          { number: 2, name: "Cat's in the Bag...", runtime: 48, still: 'https://image.tmdb.org/t/p/w500/ep2.jpg', airDate: '2008-01-27' },
        ],
      });
    }
    return Response.json({ ok: true, providers: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  const story={...CURATED_STORIES[0],id:'tmdb-tv-1396',mediaType:'tv' as const,title:'Breaking Bad',malId:null,totalUnits:62,genres:['Drama']};
  render(<StoryPlayer story={story}/>);
  const initialFrame = screen.getByTitle(story.title) as HTMLIFrameElement;
  expect(initialFrame.src).toBe('https://bingeapi.st/embed/tv/1396/1/1?autoplay=0&color=e59a52&bg=171310&title=0&pause_overlay=0&right_click=0&episodes=0&next=0&autonext=0');
  expect(await screen.findByText('Season 1 · Episode 1 · Pilot')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: story.title })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Previous episode' })).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  expect(screen.getByTitle(story.title)).toBe(initialFrame);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.getByLabelText('Playback preferences')).toHaveFocus();
  // Toggling Dim lights and Cinema mode must NOT remount the iframe
  fireEvent.click(screen.getByRole('button',{name:/Dim lights/i}));
  expect(screen.getByTitle(story.title)).toBe(initialFrame);
  fireEvent.click(screen.getByRole('button',{name:/Cinema/i}));
  expect(screen.getByTitle(story.title)).toBe(initialFrame);
  // Next episode updates current episode title and iframe URL
  fireEvent.click(screen.getByRole('button',{name:/Next episode/i}));
  expect(await screen.findByText("Season 1 · Episode 2 · Cat's in the Bag...")).toBeInTheDocument();
  expect((screen.getByTitle(story.title) as HTMLIFrameElement).src).toBe('https://bingeapi.st/embed/tv/1396/1/2?autoplay=0&color=e59a52&bg=171310&title=0&pause_overlay=0&right_click=0&episodes=0&next=0&autonext=0');
  choose('Season', 'Season 2');
  expect(await screen.findByText('Season 2 · Episode 1 · Seven Thirty-Seven')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Episode 1, Pilot' })).not.toBeInTheDocument();
  choose('Season', 'Season 1');
  expect(screen.getByRole('button', { name: "Episode 2, Cat's in the Bag..." })).toHaveAttribute('aria-pressed', 'true');
  expect(fetchMock.mock.calls.filter(([url]) => url.includes('/api/tmdb/tv'))).toHaveLength(2);
});

it('advances TV playback only after an authenticated event from the active frame', () => {
  const story = { ...CURATED_STORIES[0], id: 'tmdb-tv-1396', mediaType: 'tv' as const, title: 'Breaking Bad', malId: null, genres: ['Drama'] };
  render(<StoryPlayer story={story} />);
  const player = screen.getByTitle(story.title) as HTMLIFrameElement;
  const ended = { source: 'bingeapi_player', event: 'ended' };
  fireEvent(window, new MessageEvent('message', {
    origin: 'https://example.org', source: player.contentWindow, data: ended,
  }));
  expect(screen.getByTitle(story.title)).toBe(player);
  fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source: window, data: ended,
  }));
  expect(screen.getByTitle(story.title)).toBe(player);
  fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source: player.contentWindow, data: ended,
  }));
  expect(screen.getByTitle(story.title)).toHaveAttribute('src', expect.stringContaining('/1396/1/2?'));
  expect(localStorage.getItem('pokayori:watch-progress:' + story.id)).toContain('"status":"watched"');
});

it('enables the filmstrip arrows at the appropriate edges and scrolls only the rail', () => {
  const episodes = Array.from({ length: 10 }, (_, i) => ({
    number: i + 1, title: null, image: null, airDate: null,
  }));
  const select = vi.fn();
  render(<EpisodePicker episodes={episodes} episode={1} season={1} onSelect={select} onToggleWatched={vi.fn()} watchStates={{}} />);
  const rail = screen.getByRole('list');
  Object.defineProperties(rail, { clientWidth: { value: 500 }, scrollWidth: { value: 1000 } });
  const previous = screen.getByRole('button', { name: 'Scroll to previous episodes' });
  const next = screen.getByRole('button', { name: 'Scroll to more episodes' });
  fireEvent.scroll(rail);
  expect(previous).toBeDisabled();
  expect(next).toBeEnabled();
  fireEvent.click(next);
  expect(rail.scrollLeft).toBe(400);
  fireEvent.scroll(rail);
  fireEvent.click(next);
  fireEvent.scroll(rail);
  expect(rail.scrollLeft).toBe(500);
  expect(previous).toBeEnabled();
  expect(next).toBeDisabled();
  fireEvent.click(previous);
  expect(rail.scrollLeft).toBe(100);
  expect(select).not.toHaveBeenCalled();
});

it('renders a quiet Movie screening room without episode controls and preserves iframe on Dim lights/Cinema',()=>{
  const story={
    ...CURATED_STORIES[0],
    id:'tmdb-movie-157336',
    mediaType:'movie' as const,
    title:'Interstellar',
    malId:null,
    totalUnits:169,
    unitLabel:'min' as const,
    genres:['Sci-Fi','Drama'],
  };
  render(<StoryPlayer story={story}/>);
  const frame = screen.getByTitle('Interstellar') as HTMLIFrameElement;
  expect(frame.src).toBe('https://bingeapi.st/embed/movie/157336?autoplay=0&color=e59a52&bg=171310&title=0&pause_overlay=0&right_click=0');
  expect(screen.queryByRole('button',{name:/Next episode/i})).toBeNull();
  expect(screen.queryByLabelText('Season')).toBeNull();
  expect(screen.queryByRole('switch',{name:/Auto next/i})).toBeNull();
  // Toggling Dim lights & Cinema keeps the same iframe instance
  fireEvent.click(screen.getByRole('button',{name:/Dim lights/i}));
  expect(screen.getByTitle('Interstellar')).toBe(frame);
  fireEvent.click(screen.getByRole('button',{name:/Cinema/i}));
  expect(screen.getByTitle('Interstellar')).toBe(frame);
});


it('opens the visible chapter after filtering and supports immersive reading', async () => {
  vi.stubGlobal('scrollTo', vi.fn());
  const list = Array.from({ length: 12 }, (_, n) => ({ id: String(n), label: 'Chapter ' + (n + 1) }));
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ list }))
    .mockResolvedValueOnce(Response.json({ pages: ['https://example.org/first'] }))
    .mockResolvedValueOnce(Response.json({ pages: ['https://example.org/a', 'https://example.org/b'] }));
  vi.stubGlobal('fetch', request);
  render(<ChapterReader title="Book" storyId="filter-test" />);
  // Auto-loads Chapter 1 on open
  await screen.findByAltText('Page 1');
  // Open searchable chapter drawer and filter for Chapter 12
  fireEvent.click(screen.getByLabelText('Select chapter'));
  const search = screen.getByLabelText('Filter chapters');
  fireEvent.change(search, { target: { value: 'unavailable' } });
  expect(screen.getByText(/No chapters match/i)).toBeTruthy();
  fireEvent.change(search, { target: { value: '12' } });
  fireEvent.click(screen.getByRole('button', { name: /Chapter 12/i }));
  expect(request.mock.calls[2][0]).toBe('/api/chapters?chapter=11');
  await waitFor(() => {
    expect(screen.getByAltText('Page 1')).toHaveAttribute('src', 'https://example.org/a');
  });
  expect(screen.getByLabelText('Previous page')).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Reading settings'));
  expect(screen.getByRole('slider', { name: 'Page width' })).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Close reading settings'));
  fireEvent.click(screen.getByLabelText('Immersive'));
  expect(document.body.style.overflow).toBe('hidden');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByLabelText('Immersive')).toBeInTheDocument();
});

it('remembers episode layout and exits cinema without replacing the player', () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
  vi.stubGlobal('scrollTo', vi.fn());
  const story = { ...CURATED_STORIES[0], id: 'tmdb-tv-1396', mediaType: 'tv' as const, malId: null };
  const { container, unmount } = render(<StoryPlayer story={story} />);
  const player = screen.getByTitle(story.title);
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  choose('Episode layout', 'Below player');
  expect(localStorage.getItem('pokayori:player:prefs:v1')).toContain('"episodeLayout":"below"');
  choose('Episode layout', 'Beside player');
  expect(localStorage.getItem('pokayori:player:prefs:v1')).toContain('"episodeLayout":"beside"');
  expect(container.querySelector('.watch-with-sidebar')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Cinema' }));
  expect(screen.getByRole('button', { name: 'Exit cinema' })).toBeInTheDocument();
  expect(screen.getByTitle(story.title)).toBe(player);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('button', { name: 'Exit cinema' })).not.toBeInTheDocument();
  expect(screen.getByTitle(story.title)).toBe(player);
  unmount();
  render(<StoryPlayer story={story} />);
  expect(document.querySelector('.watch-with-sidebar')).toBeInTheDocument();
});
