# Solution

## Approach

The goal was to build a backend API for a song-sharing platform connecting artist managers with songwriters. I approached this using Prisma 6 and Schema-Based Contracts (Zod). I decided to exclude the highest level management (creating corporations and their first users) from the application - this belongs to a B2B process. This app covers just the operational management. The second key decision was to create a universal user model that can be a songwriter, artist, and even manager. All users can be invited to their roles. The goal of this approach is to reflect the reality of the music industry, where it's common for people who manage companies to also produce music and/or write songs.

## Database Design

### Core Design Decisions

1. **Universal User Model**: In the music industry, one person can have multiple roles - a songwriter might also be an artist, or even a manager. Therefore, I created a universal `User` model that can hold any combination of roles:
   - Manager (implicit M-N with Organization)
   - Songwriter (explicit M-N via `OrganizationSongwriter` with invitation status)
   - Artist (explicit M-N via `OrganizationArtist` with profession field)

2. **Invitation System**: Rather than direct user linking, I implemented an invitation-based system:
   - Managers can invite users by email (even unregistered users)
   - Invitations are matched to users by email upon registration
   - Users can accept or reject invitations
   - This models real-world workflows more accurately

3. **Pitch Targeting**: Pitches can target both:
   - Individual artists (`targetArtists` M-N relationship)
   - Organizations (`targetOrganizations` M-N relationship for industry sharing)

4. **Song URL Storage**: Songs store a URL rather than file binary. This assumes:
   - Client handles file upload to CDN
   - API receives the CDN URL for storage
   - This is more scalable and follows modern practices

5. **CUIDs**: Perfect for scenarios requiring unique IDs that are shorter than UUIDs but still resistant to collisions, such as in web applications or distributed systems.

### Schema Relationships

```
User
├── managedOrganizations[] (Manager role)
├── songwriterMemberships[] (Songwriter role with org context)
├── artistMemberships[] (Artist role with profession)
├── authoredSongs[]
├── createdPitches[]
└── pitchedAsArtist[]

Organization
├── managers[]
├── songwriters[]
├── artists[]
├── songs[]
├── pitches[]
└── receivedPitches[]

Song
├── author (User)
├── organization
└── pitches[]

Pitch
├── song
├── organization
├── manager (creator)
├── targetArtists[]
└── targetOrganizations[]
```

## Trade-offs

| Decision | Trade-off |
|----------|-----------|
| Prisma v6 instead of v7 | Simpler implementation, traditional approach |
| URL-based song storage | Simpler implementation, but requires separate CDN setup |
| Invitation system vs direct linking | More complex, but models real workflows better |
| No email verification | Faster development, but less secure for production |
| Organization creation via seed only | Simplifies API scope, but limits self-service |
| Single database for all roles | Flexible, but requires careful query design |

## What I Would Add With More Time

1. **Deep Pitch Workflow** - Draft → Contract → Production → Publication
2. **Audio Metadata Extraction** - Parse duration, bitrate, format from uploaded files
3. **Email Notifications** - Send actual invitation emails
4. **Pagination** - For listing endpoints with large datasets
5. **Search & Filtering** - Full-text search for songs and pitches
6. **Activity Feed** - Track actions within organizations
7. **Rate Limiting** - Protect API from abuse
8. **Automated Tests** - Unit and integration tests

## AI Usage

- **Kiro** was used extensively for code generation
- **Claude** for testing and debugging

