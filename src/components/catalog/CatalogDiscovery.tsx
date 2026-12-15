'use client';

import React,{useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,BookOpen,ChevronLeft,ChevronRight,Clapperboard,Compass,Film,LibraryBig,Star,Tv} from 'lucide-react';
import {StoryCard} from './StoryCard';
import {SafeCoverImage} from '../ui/SafeCoverImage';
import {formatUnitText} from '@/lib/utils/sanitize';
import type {MediaType,StoryItem} from '@/types/story';

const formats=[
  {id:'anime',label:'Anime',icon:Tv},
  {id:'movie',label:'Movies',icon:Film},
  {id:'manhwa',label:'Manhwa',icon:BookOpen},
  {id:'manga',label:'Manga',icon:LibraryBig},
  {id:'tv',label:'TV series',icon:Clapperboard},
] as const;
type Format=MediaType|'all';

function useDragScroll<T extends HTMLElement = HTMLDivElement>() {
  const rail = useRef<T>(null);
  const drag = useRef({
    active: false,
    moved: false,
    startX: 0,
    scrollLeft: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    rafId: 0,
  });
  const [dragging, setDragging] = useState(false);

  const stopInertia = () => {
    if (drag.current.rafId) {
      cancelAnimationFrame(drag.current.rafId);
      drag.current.rafId = 0;
    }
  };

  useEffect(() => stopInertia, []);

  const onMouseDown = (e: React.MouseEvent<T>) => {
    if (e.button !== 0 || !rail.current) return;
    if ((e.target as HTMLElement).closest('button')) return;
    stopInertia();
    drag.current = {
      active: true,
      moved: false,
      startX: e.pageX,
      scrollLeft: rail.current.scrollLeft,
      lastX: e.pageX,
      lastTime: performance.now(),
      velocity: 0,
      rafId: 0,
    };
  };

  const onMouseMove = (e: React.MouseEvent<T>) => {
    if (!drag.current.active || !rail.current) return;
    const dx = e.pageX - drag.current.startX;
    if (!drag.current.moved && Math.abs(dx) > 6) {
      drag.current.moved = true;
      setDragging(true);
    }
    if (drag.current.moved) {
      e.preventDefault();
      const now = performance.now();
      const dt = Math.max(8, now - drag.current.lastTime);
      const stepDx = e.pageX - drag.current.lastX;
      drag.current.velocity = (stepDx / dt) * 16;
      drag.current.lastX = e.pageX;
      drag.current.lastTime = now;
      rail.current.scrollLeft = drag.current.scrollLeft - dx;
    }
  };

  const stopDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    if (drag.current.moved) {
      let velocity = drag.current.velocity;
      const glide = () => {
        if (!rail.current || Math.abs(velocity) < 0.35) {
          drag.current.rafId = 0;
          setDragging(false);
          return;
        }
        rail.current.scrollLeft -= velocity;
        velocity *= 0.92;
        drag.current.rafId = requestAnimationFrame(glide);
      };
      if (Math.abs(velocity) >= 0.8) {
        drag.current.rafId = requestAnimationFrame(glide);
      } else {
        setDragging(false);
      }
      setTimeout(() => {
        drag.current.moved = false;
      }, 0);
    }
  };

  const onClickCapture = (e: React.MouseEvent<T>) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const scroll = (direction: number) => {
    stopInertia();
    rail.current?.scrollBy({ left: direction * (rail.current.clientWidth * 0.8), behavior: 'smooth' });
  };

  return {
    rail,
    dragging,
    scroll,
    dragProps: {
      onMouseDown,
      onMouseMove,
      onMouseUp: stopDrag,
      onMouseLeave: stopDrag,
      onClickCapture,
    },
  };
}

function Rail({title,items,href}:{title:string;items:StoryItem[];href:string}){
  const { rail, dragging, scroll, dragProps } = useDragScroll();
  if(!items.length)return null;
  return <section aria-label={title} className="space-y-5">
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">{title}</h2>
      <div className="flex items-center gap-2">
        <button aria-label={'Scroll '+title+' left'} className="rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90" onClick={()=>scroll(-1)}><ChevronLeft size={15}/></button>
        <button aria-label={'Scroll '+title+' right'} className="rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90" onClick={()=>scroll(1)}><ChevronRight size={15}/></button>
        <Link href={href} className="group ml-1 flex items-center gap-1 whitespace-nowrap text-xs font-medium text-accent transition-opacity hover:opacity-85">View all <ArrowRight size={13} className="transition-transform duration-150 group-hover:translate-x-0.5"/></Link>
      </div>
    </div>
    <div
      ref={rail}
      {...dragProps}
      className={`no-scrollbar flex gap-4 overflow-x-auto pb-4 pt-1 select-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] ${
        dragging ? 'snap-none cursor-grabbing' : 'snap-x cursor-grab'
      }`}
    >
      {items.map(story=><div className="w-[44%] max-w-[12.5rem] shrink-0 snap-start sm:w-[29%] md:w-[22%] lg:w-[16%]" key={story.id}><StoryCard story={story}/></div>)}
    </div>
  </section>;
}

export function CatalogDiscovery({stories,watchOnly=false}:{stories:StoryItem[];watchOnly?:boolean}){
  const [format,setFormat]=useState<Format>('all');
  const [topTab,setTopTab]=useState<Format>('all');
  const [topPeriod,setTopPeriod]=useState<'today'|'week'|'month'>('today');
  const { rail: topRail, dragging: topDragging, scroll: scrollTop, dragProps: topDragProps } = useDragScroll<HTMLOListElement>();
  const available=useMemo(()=>watchOnly?stories.filter(s=>s.mediaType==='anime'||s.mediaType==='movie'||s.mediaType==='tv'):stories,[stories,watchOnly]);
  const types=formats.filter(f=>available.some(s=>s.mediaType===f.id));
  const selected=format==='all'?available:available.filter(s=>s.mediaType===format);
  const newest=[...selected].filter(s=>s.year!==null&&s.status!=='upcoming').sort((a,b)=>(b.year??0)-(a.year??0)||(b.releaseDate??'').localeCompare(a.releaseDate??'')).slice(0,18);
  const upcoming=selected.filter(s=>s.status==='upcoming').sort((a,b)=>(a.year??9999)-(b.year??9999)||(a.releaseDate??'9999').localeCompare(b.releaseDate??'9999')).slice(0,18);
  const activeTopFormat = format !== 'all' ? format : topTab;
  const topPool = activeTopFormat === 'all' ? available : available.filter(s => s.mediaType === activeTopFormat);
  const currentYear = new Date().getFullYear();
  const scoreTopItem = (s: StoryItem) => {
    const base = s.rating ?? 0;
    const yr = s.year ?? 0;
    if (topPeriod === 'today') {
      return base + (s.status === 'ongoing' ? 2.5 : 0) + (yr >= currentYear - 1 ? 1.5 : yr >= currentYear - 3 ? 0.5 : 0);
    }
    if (topPeriod === 'week') {
      return base + (yr >= currentYear - 2 ? 1.5 : 0) + (s.status === 'ongoing' ? 0.8 : 0);
    }
    return base;
  };
  const ranked=[...topPool].filter(s=>s.rating!==null).sort((a,b)=>scoreTopItem(b)-scoreTopItem(a)||(b.rating??0)-(a.rating??0)).slice(0,10);
  const query=format==='all'?'':'&media='+format;
  const topQuery=activeTopFormat==='all'?'':'&media='+activeTopFormat;
  const picked=types.find(f=>f.id===format);
  const topPicked=types.find(f=>f.id===activeTopFormat);
  const periodLabel = topPeriod === 'today' ? 'Today' : topPeriod === 'week' ? 'This week' : 'This month';
  return <section aria-label="Discover your next story" className="space-y-10">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent">Discover</p>
        <h2 className="mt-1.5 font-display text-2xl font-semibold text-ink sm:text-3xl">{watchOnly?'What will you watch next?':'One place for every story'}</h2>
        <p className="mt-1.5 text-sm text-muted">{watchOnly?'Choose a film, anime or series from your catalog.':'Find something to watch or read, from any format.'}</p>
      </div>
      <Link href="/explore" className="flex items-center gap-2 text-sm text-accent"><Compass size={16}/> Browse catalog <ArrowRight size={14}/></Link>
    </div>
    <div role="group" aria-label="Discovery format" className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
      {[{id:'all' as const,label:'Everything',icon:Compass},...types].map(({id,label,icon:Icon})=>{
        const count=id==='all'?available.length:available.filter(s=>s.mediaType===id).length;
        return <button key={id} type="button" aria-pressed={format===id} onClick={()=>setFormat(id)}
          className={'flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-[0.97] '+(format===id?'border-accent bg-accent text-black':'border-border bg-surface text-ink hover:border-accent/60')}>
          <Icon size={16}/>{label}<span className="text-xs opacity-65">{count}</span>
        </button>;
      })}
    </div>
    <div className="space-y-12">
      {!!ranked.length&&<section aria-label="Highest rated" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">
                Top 10 {topPicked ? topPicked.label : 'in Pokayori'}
              </h2>
              <p className="text-xs text-muted">{periodLabel} · Highest rated {topPicked?.label.toLowerCase() ?? 'across all formats'}.</p>
            </div>
            <div role="group" aria-label="Top 10 time range" className="inline-flex rounded-full border border-border bg-surface p-0.5">
              {([
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ] as const).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={topPeriod === p.id}
                  onClick={() => setTopPeriod(p.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 active:scale-95 ${
                    topPeriod === p.id ? 'bg-accent text-black font-semibold' : 'text-muted hover:text-ink'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {format === 'all' && (
              <div role="group" aria-label="Top 10 format" className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                {[{id:'all' as const,label:'All'},...types.map(t=>({id:t.id,label:t.label}))].map(tab=>(
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={topTab===tab.id}
                    onClick={()=>setTopTab(tab.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 active:scale-95 ${
                      topTab===tab.id ? 'bg-ink text-bg' : 'bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button aria-label="Scroll Top 10 left" className="rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90" onClick={()=>scrollTop(-1)}><ChevronLeft size={15}/></button>
            <button aria-label="Scroll Top 10 right" className="rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90" onClick={()=>scrollTop(1)}><ChevronRight size={15}/></button>
            <Link href={'/explore?sort=rating'+topQuery} className="group ml-1 inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-accent transition-opacity hover:opacity-85">View all <ArrowRight size={13} className="transition-transform duration-150 group-hover:translate-x-0.5"/></Link>
          </div>
        </div>
        <ol
          key={`${topPeriod}-${activeTopFormat}`}
          ref={topRail}
          {...topDragProps}
          className={`animate-pk-fade no-scrollbar flex gap-4 overflow-x-auto pb-4 pt-1 select-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] ${
            topDragging ? 'snap-none cursor-grabbing' : 'snap-x cursor-grab'
          }`}
        >
          {ranked.map((story,index)=><li key={story.id} className="w-[78%] max-w-[18.5rem] shrink-0 snap-start sm:w-[46%] md:w-[34%] lg:w-[25%]">
            <Link href={'/story/'+story.id} className="group flex items-center gap-3.5 rounded-2xl border border-border/60 bg-surface/70 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-elevated">
              <span className="w-7 shrink-0 text-center font-display text-2xl font-bold tabular-nums text-muted/60 transition-colors group-hover:text-accent">{String(index+1).padStart(2,'0')}</span>
              <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/5"><SafeCoverImage src={story.coverImage} alt={story.title} mediaType={story.mediaType} className="h-full w-full"/></div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:text-accent">{story.title}</p>
                <p className="text-[11px] capitalize text-muted">{story.mediaType} · {story.year ?? 'Classic'} · {formatUnitText(story.totalUnits,story.unitLabel)}</p>
                <p className="flex items-center gap-1 text-xs font-semibold text-accent"><Star size={11} fill="currentColor"/>{story.rating?.toFixed(1)}</p>
              </div>
            </Link>
          </li>)}
        </ol>
      </section>}
      <div className="min-w-0 space-y-12">
        <Rail title={picked?'Recently released '+picked.label.toLowerCase():'Recently released titles'} items={newest} href={'/explore?sort=newest'+query}/>
        {!!upcoming.length&&<Rail title="Upcoming titles" items={upcoming} href={'/explore?status=upcoming&sort=newest'+query}/>}
        {format==='all'&&types.map(type=><Rail key={type.id} title={type.label} items={available.filter(s=>s.mediaType===type.id).slice(0,18)} href={'/explore?media='+type.id}/>)}
        {format!=='all'&&<Rail title={'Explore '+picked?.label.toLowerCase()} items={selected.slice(0,18)} href={'/explore?media='+format}/>}
        {!selected.length&&<p className="rounded-xl border border-border bg-surface p-5 text-muted">No titles in this format yet.</p>}
      </div>
    </div>
  </section>;
}
