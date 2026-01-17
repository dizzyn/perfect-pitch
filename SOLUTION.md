# Solution

## Approach

The goal was to build a backend API for a song-sharing platform connecting artist managers with songwriters. I approached this by:

1. **Understanding the domain** - Managers oversee organizations, songwriters create songs, and managers create pitches to share songs with target artists.
2. **Designing flexible data models** - Rather than rigid role assignments, I created a system where users can have multiple roles across multiple organizations 🎸.
3. **Building an invitation system** - Enables managers to invite users (even unregistered ones) to join their organizations.

## AI Usage

- **Kiro**/**Claude** was used extensively for code generation, API design discussions, and debugging.
- **What worked well**: Generating boilerplate code, Prisma schema design, Express route handlers, and Zod validation schemas.
- **What didn't work well**: Prisma 7 new API and Better-auth integration required manual debugging due to specific configuration requirements.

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
| Prisma v6 instead of the v7 | Simpler implementation, traditional |
| URL-based song storage | Simpler implementation, but requires separate CDN setup |
| Invitation system vs direct linking | More complex, but models real workflows better |
| No email verification | Faster development, but less secure for production |
| Organization creation via seed only | Simplifies API scope, but limits self-service |
| Single database for all roles | Flexible, but requires careful query design |

## What I Would Add With More Time

1. **Deep Pitch workflow** - Draft -> Contract -> Production -> Publication
2. **Audio Metadata Extraction** - Parse duration, bitrate, format from uploaded files
3. **Email Notifications** - Send actual invitation emails
4. **Pagination** - For listing endpoints with large datasets
5. **Search & Filtering** - Full-text search for songs and pitches
6. **Activity Feed** - Track actions within organizations
7. **Rate Limiting** - Protect API from abuse
8. **Automated Tests** - Unit and integration tests

## Challenges

1. **better-auth Integration**: The library's Prisma adapter required specific schema fields. Solved by carefully following their documentation and ensuring all required fields were present.

2. **Role-based Access Control**: Determining which endpoints each role should access. Solved by creating middleware that checks organization membership.

3. **Invitation Matching**: Handling invitations for users who haven't registered yet. Solved by storing invitations by email and matching on login.

