# Perfect Pitch API

A backend API for a song-sharing platform that connects artist managers with songwriters.

## Quick Start

```bash
# Clone the repository
git clone <repo-url>
cd perfect-pitch

# Copy environment file
cp .env.example .env

# Start with Docker
docker compose up

# Start just the DB
docker compose up mysql
```

The API will be available at `http://localhost:3000`.

API documentation (Swagger UI) is available at `http://localhost:3000/docs`.

## Default Test User

After startup, a test user and organization are seeded:

- **Email**: `john@example.com`
- **Password**: `london`
- **Organization**: Abbey Road

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm start` | Start production server |
| `pnpm test` | Run test scenario |
| `pnpm db:migrate` | Create new migration |
| `pnpm db:migrate:deploy` | Apply migrations |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm db:reset` | Reset database |
| `pnpm type-check` | Run TypeScript type checking |

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/sign-up/email` | Register new user |
| POST | `/api/auth/sign-in/email` | Sign in |
| POST | `/api/auth/sign-out` | Sign out |
| POST | `/api/auth/change-password` | Change password |

### User Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/invitations` | List user's invitations |
| POST | `/api/users/invitations/:id/respond` | Accept/reject invitation |
| GET | `/api/users/organizations` | List user's organizations |
| GET | `/api/users/pitches` | List pitches for user |
| POST | `/api/users/songs` | Upload a song (songwriter) |

### Organization Management (Manager only)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/organizations/:orgId/songwriters` | Invite user to org |
| DELETE | `/api/organizations/:orgId/songwriters/:userId` | Remove songwriter |
| POST | `/api/organizations/:orgId/artists` | Add artist |
| PATCH | `/api/organizations/:orgId/artists/:userId` | Edit artist |
| DELETE | `/api/organizations/:orgId/artists/:userId` | Remove artist |
| POST | `/api/organizations/:orgId/managers` | Add manager |
| DELETE | `/api/organizations/:orgId/managers/:userId` | Remove manager |
| GET | `/api/organizations/:orgId/users` | List org users |
| GET | `/api/organizations/:orgId/songs` | List org songs |
| DELETE | `/api/organizations/:orgId/songs/:songId` | Remove song |
| POST | `/api/organizations/:orgId/pitches` | Create pitch |
| GET | `/api/organizations/:orgId/pitches` | List pitches |
| PATCH | `/api/organizations/:orgId/pitches/:pitchId` | Edit pitch |
| DELETE | `/api/organizations/:orgId/pitches/:pitchId` | Delete pitch |

## Example Requests (cURL)

These examples form a complete workflow sequence. Follow them in order.

### Authentication

The API uses cookie-based sessions. When you login or register, the response includes a `Set-Cookie` header with the session token. Use `-c` to save cookies and `-b` to send them.

### 1. Login as Manager

```bash
curl -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -c manager-cookies.txt \
  -d '{
    "email": "john@example.com",
    "password": "london"
  }'
```

The session token is saved to `manager-cookies.txt`. Use `-b manager-cookies.txt` in subsequent requests.

### 2. Get Manager's Organizations

```bash
curl -X GET http://localhost:3000/api/users/organizations \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt
```

**Response:** Save the `organizationId` from the response for the next steps.

```json
{
  "success": true,
  "organizations": [
    { "organizationId": "abc123", "organizationName": "Abbey Road", "roles": ["manager"] }
  ]
}
```

### 3. Invite a Songwriter

Replace `{orgId}` with the `organizationId` from step 2.

```bash
curl -X POST http://localhost:3000/api/organizations/{orgId}/songwriters \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "email": "songwriter@example.com",
    "role": "songwriter"
  }'
```

### 4. Invite an Artist

```bash
curl -X POST http://localhost:3000/api/organizations/{orgId}/songwriters \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "email": "artist@example.com",
    "role": "artist",
    "profession": "Vocalist"
  }'
```

### 5. Register New User (Songwriter)

```bash
curl -X POST http://localhost:3000/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -c songwriter-cookies.txt \
  -d '{
    "email": "songwriter@example.com",
    "password": "password123",
    "name": "Bob Dylan"
  }'
```

The session token is saved to `songwriter-cookies.txt`.

### 6. View Invitations (as Songwriter)

```bash
curl -X GET http://localhost:3000/api/users/invitations \
  -H "Content-Type: application/json" \
  -b songwriter-cookies.txt
```

**Response:** Save the invitation `id` for the next step.

```json
{
  "success": true,
  "invitations": [
    { "id": "inv123", "role": "songwriter", "organizationName": "Abbey Road", ... }
  ]
}
```

### 7. Accept Invitation

Replace `{invitationId}` with the `id` from step 6.

```bash
curl -X POST http://localhost:3000/api/users/invitations/{invitationId}/respond \
  -H "Content-Type: application/json" \
  -b songwriter-cookies.txt \
  -d '{
    "accept": true
  }'
```

### 8. Upload a Song (as Songwriter)

```bash
curl -X POST http://localhost:3000/api/users/songs \
  -H "Content-Type: application/json" \
  -b songwriter-cookies.txt \
  -d '{
    "title": "Bohemian Rhapsody",
    "url": "https://cdn.example.com/bohemian-rhapsody.mp3"
  }'
```

**Response:** Save the song `id` for creating a pitch.

```json
{ "success": true, "id": "song123" }
```

### 9. List Songs (as Manager)

```bash
curl -X GET http://localhost:3000/api/organizations/{orgId}/songs \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt
```

### 10. Create a Pitch (as Manager)

Replace `{songId}` with the song ID and `{artistUserId}` with the artist's user ID (from `/api/organizations/{orgId}/users`).

```bash
curl -X POST http://localhost:3000/api/organizations/{orgId}/pitches \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "songId": "{songId}",
    "tags": "rock, opera, epic",
    "description": "Perfect for a dramatic performance",
    "targetArtistIds": ["{artistUserId}"]
  }'
```

## Assumptions

1. **File uploads**: Songs are uploaded to a CDN by the client. The API only stores the resulting URL, not the file itself.

2. **Organization creation**: Organizations and their first manager are created through database seeding or direct DB access. The API doesn't expose organization creation to maintain controlled growth.

3. **Authentication**: Minimal implementation using email/password. Production would need password reset, SSO, email verification, etc.

4. **Invitations**: No emails are sent. Users check their invitations upon login. Invitations can be sent to unregistered users and are automatically matched by email after registration.

## Project Structure

```
perfect-pitch/
├── src/
│   ├── server.ts      # Express app and routes
│   ├── auth.ts        # better-auth configuration
│   ├── db.ts          # Prisma client
│   ├── contract.ts    # Zod schemas and OpenAPI definitions
│   └── docs.ts        # Swagger documentation generator
├── prisma/
│   ├── schema.prisma  # Database schema
│   ├── migrations/    # Database migrations
│   └── seed.ts        # Database seeding
├── docker-compose.yml
├── package.json
├── SOLUTION.md        # Design decisions and trade-offs
└── README.md
```
