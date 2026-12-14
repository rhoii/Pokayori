import React from 'react';
import {render,screen,fireEvent,within} from '@testing-library/react';
import {expect,it} from 'vitest';
import {CatalogDiscovery} from './CatalogDiscovery';
import {CURATED_STORIES} from '@/data/curatedCatalog';
import {ShelfProvider} from '@/lib/store/shelfStore';

it('switches the home discovery catalog from all media to manhwa',()=>{
  render(<ShelfProvider><CatalogDiscovery stories={CURATED_STORIES}/></ShelfProvider>);
  expect(screen.getByRole('region',{name:'Movies'})).toBeInTheDocument();
  expect(screen.getByRole('region',{name:'Anime'})).toBeInTheDocument();
  expect(screen.getByRole('region',{name:'Manhwa'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/Manhwa 6/}));
  expect(screen.getByRole('button',{name:/Manhwa 6/})).toHaveAttribute('aria-pressed','true');
  expect(screen.queryByRole('region',{name:'Movies'})).not.toBeInTheDocument();
  const manhwa=screen.getByRole('region',{name:'Explore manhwa'});
  expect(within(manhwa).getByRole('heading',{name:"Omniscient Reader's Viewpoint"})).toBeInTheDocument();
});
it('shows only watchable formats on the Watch page',()=>{
  render(<ShelfProvider><CatalogDiscovery stories={CURATED_STORIES} watchOnly/></ShelfProvider>);
  expect(screen.getByRole('button',{name:/Movies 6/})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/Manhwa 6/})).not.toBeInTheDocument();
  expect(screen.queryByRole('region',{name:'Manga'})).not.toBeInTheDocument();
});
