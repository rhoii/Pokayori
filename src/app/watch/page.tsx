import React from 'react';
import type {Metadata} from 'next';
import {queryCatalog} from '@/lib/catalog/catalog';
import {CatalogDiscovery} from '@/components/catalog/CatalogDiscovery';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Watch',description:'Explore anime, movies and television series in Pokayori.'};

export default async function WatchPage(){
  const stories=await queryCatalog({includeLive:true});
  return <div className="space-y-7">
    <div className="rounded-2xl border border-border bg-gradient-to-br from-surface to-bg p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent">Pokayori theater</p>
      <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Watch your next story</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">Find a movie, anime or series and choose its episode directly from the title page.</p>
    </div>
    <CatalogDiscovery stories={stories} watchOnly/>
  </div>;
}
