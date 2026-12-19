# DMCA & Copyright Policy

Pokayori is an open-source media discovery, tracking, and playback interface for **Movies, TV Series, Anime, Manga, and Manhwa**.

## 1. No Hosted Media Content

Pokayori does not include a hosted media catalog in its repository. A deployed instance can relay media through its proxy routes. Operators must have permission for that use.

- Metadata, artwork, cast, and cross-media relationships are retrieved from public metadata APIs (**TMDB**, **AniList**, **ARM**, and **AniZip**).
- Playback and reading sources are resolved dynamically through third-party public APIs, user-configured self-hosted servers (such as **Komga** or a custom HLS backend), or local user-supplied files that remain strictly on the user's device.
- Where official streaming or reading platforms exist (e.g., Crunchyroll, WEBTOON, VIZ Manga, Netflix), Pokayori surfaces direct **Official Links** on each Story Details page.

## 2. Third-Party Responsibility

External streams, embeds, and chapter images may be served by their providers or relayed through an instance's proxy. Operators should review the licensing and availability of each configured source.

## 3. Copyright Infringement / Takedown Requests

Pokayori respects the intellectual property rights of creators, studios, and publishers.

If you are a copyright owner (or authorized agent) and believe that a specific curated reference, metadata entry, or third-party provider integration accessible through a deployed instance of Pokayori infringes your copyright, please contact the instance operator with:

1. **Identification of the copyrighted work** claimed to have been infringed.
2. **Exact URL(s) or identifier(s)** on the deployed instance where the reference appears.
3. **Your contact information** (name, organization, email address, and phone number).
4. **A good-faith statement** that the disputed use is not authorized by the copyright owner, its agent, or the law.
5. **A statement under penalty of perjury** that the information in your notice is accurate and that you are the copyright owner or authorized to act on the owner's behalf, along with an electronic or physical signature.

For self-hosted or forked deployments, please replace the contact placeholder below with your designated DMCA agent address:

- **Designated Contact**: `dmca@your-domain.example` *(update before public deployment)*
- **Source Code / Repository Issues**: Report repository-level metadata or blocklist requests via the project's GitHub repository.

Upon receipt of a valid notice, we will promptly review and remove or disable access to the identified reference where applicable.
