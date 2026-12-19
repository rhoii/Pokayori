import { cineproProvider } from './cinepro';
import { bingebangProvider } from './bingebang';
import { animeHlsProvider } from './anime-hls';
import { miruroHlsProvider } from './miruro-hls';
import { authorizedHlsProvider } from './authorized-hls';
import type { StreamingProvider } from '../types';

export { cineproProvider, bingebangProvider, animeHlsProvider, miruroHlsProvider };

/** Independently configurable Anime HLS provider registry (AniKoto primary, Miruro secondary) */
export function getDefaultAnimeProviders(): StreamingProvider[] {
  return [animeHlsProvider, miruroHlsProvider, authorizedHlsProvider];
}

/** Independently configurable Movie & TV provider registry (HLS-first CinePro Core + preserved BingeBang fallback) */
export function getDefaultMovieTvProviders(): StreamingProvider[] {
  return [cineproProvider, bingebangProvider];
}

export function getDefaultStreamingProviders(): StreamingProvider[] {
  return [...getDefaultAnimeProviders(), ...getDefaultMovieTvProviders()];
}
