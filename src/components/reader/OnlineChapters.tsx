import React, {useEffect,useState} from 'react';
import {Button} from '../ui/Button';

type Item = {id:string;label:string};
export function OnlineChapters({title,storyId,open}:{title:string;storyId:string;open:(pages:string[],id:string)=>void}) {
  const key = 'pokayori:chapter:'+storyId;
  const [offset,setOffset] = useState(() => {
    try { return Number(localStorage.getItem(key+':offset')) || 0; } catch { return 0; }
  });
  const [list,setList] = useState<Item[]>([]);
  const [more,setMore] = useState(false);
  const [index,setIndex] = useState(0);
  const [status,setStatus] = useState('Finding English chapters…');
  const [retry,setRetry] = useState(0);
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setList([]); setMore(false); setStatus('Finding English chapters…');
    fetch('/api/chapters?title='+encodeURIComponent(title)+'&offset='+offset,{signal:controller.signal})
      .then(r=>r.json()).then(data=>{
        if(controller.signal.aborted) return;
        if(!data.list) throw new Error();
        setList(data.list); setMore(data.more);
        let saved = '';
        try { saved = localStorage.getItem(key) || ''; } catch {}
        setIndex(Math.max(0,data.list.findIndex((item:Item)=>item.id===saved)));
        setStatus(data.list.length ? '' : 'No readable English chapters in these results.');
      }).catch(()=>{if(!controller.signal.aborted) setStatus('Could not reach MangaDex.');});
    return ()=>controller.abort();
  },[title,offset,key,retry]);

  async function read(i:number) {
    const id = list[i].id;
    setBusy(true); setStatus('Loading pages…');
    try {
      const response = await fetch('/api/chapters?chapter='+id);
      const data = await response.json();
      if(!data.pages?.length) throw new Error();
      setIndex(i); open(data.pages,id); setStatus('');
      try { localStorage.setItem(key,id); localStorage.setItem(key+':offset',String(offset)); } catch {}
    } catch { setStatus('Could not load this chapter. Try another entry.'); }
    finally { setBusy(false); }
  }

  return <div className="space-y-2 rounded-xl bg-bg p-3">
    <a href="https://mangadex.org" target="_blank" rel="noreferrer" className="text-sm text-accent">MangaDex · English</a>
    <div className="flex flex-wrap items-center gap-2">
      {offset>0 && <button disabled={busy} onClick={()=>setOffset(offset-100)}>Earlier results</button>}
      {list.length>0 && <>
        <select className="max-w-full rounded-lg bg-surface p-2" aria-label="Chapter" disabled={busy} value={index} onChange={e=>setIndex(+e.target.value)}>
          {list.map((item,i)=><option key={item.id} value={i}>{item.label}</option>)}
        </select>
        <Button disabled={busy} onClick={()=>read(index)}>Read chapter</Button>
        <Button variant="secondary" disabled={busy || index+1>=list.length} onClick={()=>read(index+1)}>Next entry</Button>
      </>}
      {more && <button disabled={busy} onClick={()=>setOffset(offset+100)}>More results</button>}
    </div>
    <p role="status" className="text-xs text-muted">{status} {status.startsWith('Could') && <button onClick={()=>setRetry(retry+1)}>Retry</button>}</p>
  </div>;
}
