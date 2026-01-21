# Perfect Pitch API

A backend API for a song-sharing platform that connects artist managers with songwriters.

## Quick Start

```bash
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

### 2. Create a New Organization (Optional)

Managers can create a new organization and are automatically assigned to it:

```bash
curl -X POST http://localhost:3000/api/organizations \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "name": "My New Studio"
  }'
```

**Response:** Save the `organizationId` from the response.

```json
{
  "success": true,
  "organizationId": "xyz789",
  "message": "Organization created successfully. You have been assigned as manager."
}
```

### 2a. Get Organization Details (Optional)

```bash
curl -X GET http://localhost:3000/api/organizations/{orgId} \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt
```

### 2b. Update Organization (Optional)

```bash
curl -X PATCH http://localhost:3000/api/organizations/{orgId} \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "name": "Updated Studio Name"
  }'
```

### 2c. Delete Organization (Optional)

```bash
curl -X DELETE http://localhost:3000/api/organizations/{orgId} \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt
```

### 3. Get Manager's Organizations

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

### 4. Invite a Songwriter

Replace `{orgId}` with the `organizationId` from step 2 or step 3.

```bash
curl -X POST http://localhost:3000/api/organizations/{orgId}/invitations \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "email": "songwriter@example.com",
    "role": "songwriter"
  }'
```

### 5. Invite an Artist

```bash
curl -X POST http://localhost:3000/api/organizations/{orgId}/invitations \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt \
  -d '{
    "email": "artist@example.com",
    "role": "artist",
    "profession": "Vocalist"
  }'
```

### 6. Register New User (Songwriter)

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

### 7. View Invitations (as Songwriter)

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

### 8. Accept Invitation

Replace `{invitationId}` with the `id` from step 7.

```bash
curl -X POST http://localhost:3000/api/users/invitations/{invitationId}/respond \
  -H "Content-Type: application/json" \
  -b songwriter-cookies.txt \
  -d '{
    "accept": true
  }'
```

### 9. Upload a Song (as Songwriter)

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

### 10. List Songs (as Manager)

```bash
curl -X GET http://localhost:3000/api/organizations/{orgId}/songs \
  -H "Content-Type: application/json" \
  -b manager-cookies.txt
```

### 11. Create a Pitch (as Manager)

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

## API Endpoints

Full interactive documentation available at `http://localhost:3000/docs`

### Public Endpoints (No Auth Required)
- `GET /api/organizations` - List all organizations
- `GET /api/pitches` - List all pitches

### Authentication
- `POST /api/auth/sign-up/email` - Register new user
- `POST /api/auth/sign-in/email` - Sign in with email/password
- `POST /api/auth/sign-out` - Sign out current user
- `POST /api/auth/change-password` - Change password

### User Endpoints (Authenticated)
- `GET /api/users/invitations` - List user's invitations
- `POST /api/users/invitations/:invitationId/respond` - Accept/reject invitation
- `GET /api/users/organizations` - List user's organizations and roles
- `GET /api/users/pitches` - List pitches targeting user or authored by user
- `POST /api/users/songs` - Upload new song (songwriter only)

### Organizations (Manager Only)
- `POST /api/organizations` - Create organization (creator becomes manager)
- `GET /api/organizations/:orgId` - Get organization details
- `PATCH /api/organizations/:orgId` - Update organization
- `DELETE /api/organizations/:orgId` - Delete organization

### Invitations (Manager Only)
- `POST /api/organizations/:orgId/invitations` - Invite user to organization
- `GET /api/organizations/:orgId/invitations` - List pending invitations
- `DELETE /api/organizations/:orgId/invitations/:invitationId` - Delete invitation

### Songwriters (Manager Only)
- `GET /api/organizations/:orgId/songwriters` - List songwriters
- `GET /api/organizations/:orgId/songwriters/:userId` - Get songwriter details
- `POST /api/organizations/:orgId/songwriters` - Add songwriter
- `PATCH /api/organizations/:orgId/songwriters/:userId` - Update songwriter
- `DELETE /api/organizations/:orgId/songwriters/:userId` - Remove songwriter

### Artists (Manager Only)
- `GET /api/organizations/:orgId/artists` - List artists
- `GET /api/organizations/:orgId/artists/:userId` - Get artist details
- `POST /api/organizations/:orgId/artists` - Add artist with profession
- `PATCH /api/organizations/:orgId/artists/:userId` - Update artist profession
- `DELETE /api/organizations/:orgId/artists/:userId` - Remove artist

### Managers (Manager Only)
- `GET /api/organizations/:orgId/managers` - List managers
- `GET /api/organizations/:orgId/managers/:userId` - Get manager details
- `POST /api/organizations/:orgId/managers` - Add manager
- `PATCH /api/organizations/:orgId/managers/:userId` - Update manager
- `DELETE /api/organizations/:orgId/managers/:userId` - Remove manager

### Songs (Manager Only)
- `GET /api/organizations/:orgId/songs` - List songs (supports filtering/sorting)
- `GET /api/organizations/:orgId/songs/:songId` - Get song details
- `POST /api/organizations/:orgId/songs` - Create song
- `PATCH /api/organizations/:orgId/songs/:songId` - Update song
- `DELETE /api/organizations/:orgId/songs/:songId` - Delete song

### Pitches (Manager Only)
- `GET /api/organizations/:orgId/pitches` - List pitches
- `GET /api/organizations/:orgId/pitches/:pitchId` - Get pitch details
- `POST /api/organizations/:orgId/pitches` - Create pitch
- `PATCH /api/organizations/:orgId/pitches/:pitchId` - Update pitch
- `DELETE /api/organizations/:orgId/pitches/:pitchId` - Delete pitch

## Assumptions

1. **File uploads**: Songs are uploaded to a CDN by the client. The API only stores the resulting URL, not the file itself.

2. **Organization creation**: Managers can create organizations with full CRUD operations (Create, Read, Update, Delete) and are automatically assigned to them. The first user must be created externally via registration.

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
