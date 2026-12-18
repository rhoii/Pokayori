import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {CURATED_STORIES} from '@/data/curatedCatalog';
import {StoryPlayer} from './StoryPlayer';
import {ChapterReader} from '../reader/ChapterReader';
import {anilistId,bingeApiUrl,providerId,embedUrl,vidNestUrl} from '@/lib/media/providers';

beforeEach(()=>{vi.stubGlobal("fetch",vi.fn(()=>new Promise(()=>{})));});
afterEach(()=>{vi.unstubAllGlobals();localStorage.clear();});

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

it('opens immediately and advances only on an authenticated frame event',()=>{
  const story = CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByText('Other ways to watch'));
  fireEvent.click(screen.getByText('Show alternate players'));
  fireEvent.click(screen.getByText('Gintoki'));
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/mal/52991/1/sub');
  fireEvent.change(screen.getByLabelText('Audio'),{target:{value:'dub'}});
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/mal/52991/1/dub');
});

it('opens the selected online chapter and remembers its ID',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(Response.json({list:[{id:'abc',label:'Ch. 1'}]}))
    .mockResolvedValueOnce(Response.json({pages:['https://example.org/1.jpg']})));
  render(<ChapterReader storyId="book" title="Book"/>);
  expect(await screen.findByAltText('Page 1')).toHaveAttribute('src','https://example.org/1.jpg');
  expect(localStorage.getItem('pokayori:chapter:book')).toBe('abc');
});

it('returns to the same episode in the episode picker if AnimePahe fails',async()=>{
  const story = CURATED_STORIES.find(s=>s.id==='solo-leveling-anime')!;
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({error:'Title search: provider unavailable (503)'},{status:502})));
  render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByText('Other ways to watch'));
  expect(screen.getByRole('link',{name:/Watch episode 1 on Crunchyroll/i})).toHaveAttribute('href','https://www.crunchyroll.com/watch/G9DUEMW42/im-used-to-it');
  fireEvent.click(screen.getByLabelText('Episode 2'));
  fireEvent.click(screen.getByText('Show alternate players'));

  expect(await screen.findByText('Retry sources')).toBeTruthy();
  expect(screen.getByText('Watch episode 2 on Crunchyroll')).toBeTruthy();
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megaplay.buzz/stream/mal/52299/2/sub');
  fireEvent.click(screen.getAllByText('Kagura')[1]);
  expect(screen.getByTitle(story.title)).toHaveAttribute('src','https://megavid.buzz/mal/52299/2/sub?autoplay=false');
});

it('reloads a blank player and switches sources without losing the selected episode',()=>{
  const story = CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByText('Other ways to watch'));
  fireEvent.click(screen.getByText('Show alternate players'));
  fireEvent.click(screen.getByText('Kagura'));
  fireEvent.click(screen.getByText('Next'));
  const frame = screen.getByTitle(story.title);
  expect(frame.getAttribute('src')).toBe('https://megavid.buzz/mal/52991/2/sub?autoplay=false');
  fireEvent.click(screen.getByText('Reload player'));
  expect(screen.getByTitle(story.title)).not.toBe(frame);
  fireEvent.click(screen.getByText('Back to episodes'));
  expect(screen.getByLabelText('Episode 2')).toHaveAttribute('aria-pressed','true');});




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
  const mock=vi.fn(async()=>Response.json({title:story.title,link:'https://animepahe.pw/play/example',
    options:[{url:'https://media.example/1.mp4',label:'720p'},{url:'https://kwik.si/e/example',label:'Backup'}]}));
  vi.stubGlobal('fetch',mock);
  const {container}=render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  await screen.findByLabelText('Quality and audio');
  const video=container.querySelector('video')!;
  expect(video.src).toBe('https://media.example/1.mp4');
  fireEvent.ended(video);
  expect(screen.getByLabelText('Episode 2')).toHaveAttribute('aria-pressed','true');
  await screen.findByLabelText('Quality and audio');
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
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  await screen.findByText('Sadaharu',{selector:'strong'});
  expect(container.querySelector('video')?.src).toBe('https://cdn.example/2.mp4');
});
it('plays a Sadaharu response without an external page and filters episodes in list view',async()=>{
  const story=CURATED_STORIES.find(s=>s.id==='frieren-anime')!;
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('source=binge')
    ? Response.json({provider:'BingeAPI',options:[{url:'https://cdn.example/ep.mp4',label:'sub'}]})
    : Response.json(null)));
  const {container}=render(<StoryPlayer story={story}/>);
  fireEvent.click(screen.getByLabelText('Playback preferences'));
  await screen.findByText('Sadaharu',{selector:'strong'});
  expect(container.querySelector('video')?.src).toBe('https://cdn.example/ep.mp4');
  // Defaults to editorial list view in sidebar; verify Gallery / Grid / List toggles and episode jump
  fireEvent.click(screen.getByLabelText('Gallery'));
  fireEvent.click(screen.getByLabelText('Grid'));
  fireEvent.click(screen.getByLabelText('List'));
  fireEvent.change(screen.getByLabelText('Jump to episode'),{target:{value:'22'}});
  fireEvent.click(screen.getByLabelText('Episode 22'));
  expect(screen.getByLabelText('Episode 22')).toHaveAttribute('aria-pressed','true');
  await screen.findByText('Sadaharu',{selector:'strong'});
});

it('defaults to Sadaharu for TV, loads TMDB episode metadata, and preserves iframe on Dim lights/Cinema',async()=>{
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/api/tmdb/tv')) {
      return Response.json({
        seasons: [
          { number: 1, name: 'Season 1', episodeCount: 7 },
          { number: 2, name: 'Season 2', episodeCount: 13 },
        ],
        episodes: [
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
  // Real TMDB episode title & runtime appear in the current episode bar
  expect(await screen.findByRole('heading', { name: 'Pilot' })).toBeTruthy();
  expect(screen.getByText(/Season 1 · Episode 01 · 58 min/)).toBeTruthy();
  // Toggling Dim lights and Cinema mode must NOT remount the iframe
  fireEvent.click(screen.getByRole('button',{name:/Dim lights/i}));
  expect(screen.getByTitle(story.title)).toBe(initialFrame);
  fireEvent.click(screen.getByRole('button',{name:/Cinema/i}));
  expect(screen.getByTitle(story.title)).toBe(initialFrame);
  // Next episode updates current episode title and iframe URL
  fireEvent.click(screen.getByRole('button',{name:/Next episode/i}));
  expect(await screen.findByRole('heading', { name: "Cat's in the Bag..." })).toBeTruthy();
  expect(screen.getByText(/Season 1 · Episode 02 · 48 min/)).toBeTruthy();
  expect((screen.getByTitle(story.title) as HTMLIFrameElement).src).toBe('https://bingeapi.st/embed/tv/1396/1/2?autoplay=0&color=e59a52&bg=171310&title=0&pause_overlay=0&right_click=0&episodes=0&next=0&autonext=0');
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
