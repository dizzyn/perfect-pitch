import express, { Request, Response, NextFunction } from 'express';
import swaggerUi from 'swagger-ui-express';
import { z } from 'zod';
import dotenv from 'dotenv';
import { toNodeHandler, fromNodeHeaders } from 'better-auth/node';
import { hashPassword, verifyPassword } from 'better-auth/crypto';

dotenv.config();

import { auth } from './auth';
import { 
  SongSchema, 
  InviteUserSchema,
  AddArtistSchema,
  EditArtistSchema,
  AddManagerSchema,
  ListUsersQuerySchema,
  RespondToInvitationSchema,
  ChangePasswordSchema,
  ListSongsQuerySchema,
  CreatePitchSchema,
  EditPitchSchema
} from './contract';
import { getOpenApiDocumentation } from './docs';
import { prisma } from './db';

const app = express();

// Extend Express Request to include user
interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

// Mount express json middleware first
app.use(express.json());

// Better Auth handler - must come before other routes
app.use("/api/auth", toNodeHandler(auth));

// Debug middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// Auth middleware
const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) return res.status(401).json({ error: "Unauthorized" });
    req.user = session.user;
    next();
};

// Swagger documentation
app.use('/docs', swaggerUi.serve, swaggerUi.setup(getOpenApiDocumentation()));

// Validation helper
const validate = (schema: z.ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: result.error.issues });
  }
  next();
};

// POST /api/auth/change-password
app.post('/api/auth/change-password', requireAuth, validate(ChangePasswordSchema), async (req: AuthRequest, res: Response) => {
  const { oldPassword, newPassword } = req.body;
  const userId = req.user!.id;

  // Get user's account with password
  const account = await prisma.account.findFirst({
    where: {
      userId,
      providerId: 'credential'
    }
  });

  if (!account || !account.password) {
    return res.status(401).json({ error: 'No password account found' });
  }

  // Verify old password using better-auth
  const isValid = await verifyPassword({
    password: oldPassword,
    hash: account.password
  });

  if (!isValid) {
    return res.status(401).json({ error: 'Incorrect old password' });
  }

  // Hash new password
  const hashedPassword = await hashPassword(newPassword);

  // Update password
  await prisma.account.update({
    where: { id: account.id },
    data: {
      password: hashedPassword
    }
  });

  res.json({ success: true, message: 'Password changed successfully' });
});

// Helper to check if user is manager
async function isManager(userId: string, orgId: string): Promise<boolean> {
  const org = await prisma.organization.findFirst({
    where: {
      id: orgId,
      managers: {
        some: { id: userId }
      }
    }
  });
  return !!org;
}

// --- USER MANAGEMENT ENDPOINTS ---

// GET /api/users/invitations
app.get('/api/users/invitations', requireAuth, async (req: AuthRequest, res: Response) => {
  const userEmail = req.user!.email;

  const invitations = await prisma.invitation.findMany({
    where: {
      email: userEmail
    },
    include: {
      organization: true,
      inviter: true
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  const formattedInvitations = invitations.map((inv: any) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role.toLowerCase(),
    profession: inv.artists_profession,
    organizationId: inv.organizationId,
    organizationName: inv.organization.name,
    inviterName: inv.inviter.name,
    createdAt: inv.createdAt.toISOString()
  }));

  res.json({ success: true, invitations: formattedInvitations });
});

// POST /api/users/invitations/:invitationId/respond
app.post('/api/users/invitations/:invitationId/respond', requireAuth, validate(RespondToInvitationSchema), async (req: AuthRequest, res: Response) => {
  const { invitationId } = req.params as { invitationId: string };
  const { accept } = req.body;
  const userEmail = req.user!.email;

  const invitation = await prisma.invitation.findUnique({
    where: { id: invitationId }
  });

  if (!invitation) {
    return res.status(404).json({ error: 'Invitation not found' });
  }

  // Check if the invitation is for this user
  if (invitation.email !== userEmail) {
    return res.status(403).json({ error: 'Forbidden - This invitation is not for you' });
  }

  if (accept) {
    // Accept invitation - create appropriate organization relationship
    const userId = req.user!.id;
    const orgId = invitation.organizationId;

    switch (invitation.role) {
      case 'MANAGER':
        await prisma.organization.update({
          where: { id: orgId },
          data: {
            managers: {
              connect: { id: userId }
            }
          }
        });
        break;

      case 'SONGWRITER':
        await prisma.organizationSongwriter.create({
          data: {
            userId,
            organizationId: orgId,
            invitationAccepted: true
          }
        });
        break;

      case 'ARTIST':
        await prisma.organizationArtist.create({
          data: {
            userId,
            organizationId: orgId,
            profession: invitation.artists_profession || 'Artist'
          }
        });
        break;
    }

    // Delete the invitation after acceptance
    await prisma.invitation.delete({
      where: { id: invitationId }
    });

    res.json({ success: true, message: 'Invitation accepted successfully' });
  } else {
    // Reject invitation - just delete it
    await prisma.invitation.delete({
      where: { id: invitationId }
    });

    res.json({ success: true, message: 'Invitation rejected successfully' });
  }
});

// GET /api/users/organizations
app.get('/api/users/organizations', requireAuth, async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  // Get all organizations where user is a manager
  const managerOrgs = await prisma.organization.findMany({
    where: {
      managers: {
        some: { id: userId }
      }
    },
    select: {
      id: true,
      name: true
    }
  });

  // Get all organizations where user is a songwriter
  const songwriterOrgs = await prisma.organizationSongwriter.findMany({
    where: { userId },
    include: {
      organization: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  // Get all organizations where user is an artist
  const artistOrgs = await prisma.organizationArtist.findMany({
    where: { userId },
    include: {
      organization: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  // Combine all organizations
  const orgsMap = new Map();

  managerOrgs.forEach((org: any) => {
    if (!orgsMap.has(org.id)) {
      orgsMap.set(org.id, {
        organizationId: org.id,
        organizationName: org.name,
        roles: []
      });
    }
    orgsMap.get(org.id).roles.push('manager');
  });

  songwriterOrgs.forEach((sw: any) => {
    if (!orgsMap.has(sw.organization.id)) {
      orgsMap.set(sw.organization.id, {
        organizationId: sw.organization.id,
        organizationName: sw.organization.name,
        roles: []
      });
    }
    orgsMap.get(sw.organization.id).roles.push('songwriter');
  });

  artistOrgs.forEach((artist: any) => {
    if (!orgsMap.has(artist.organization.id)) {
      orgsMap.set(artist.organization.id, {
        organizationId: artist.organization.id,
        organizationName: artist.organization.name,
        roles: [],
        profession: artist.profession
      });
    } else {
      orgsMap.get(artist.organization.id).profession = artist.profession;
    }
    orgsMap.get(artist.organization.id).roles.push('artist');
  });

  const organizations = Array.from(orgsMap.values());

  res.json({ success: true, organizations });
});

// GET /api/users/pitches
app.get('/api/users/pitches', requireAuth, async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  // Get pitches where user is target artist OR author of the song
  const pitches = await prisma.pitch.findMany({
    where: {
      OR: [
        {
          targetArtists: {
            some: { id: userId }
          }
        },
        {
          song: {
            authorId: userId
          }
        }
      ]
    },
    include: {
      song: true,
      organization: true,
      manager: true
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  const formattedPitches = pitches.map((pitch: any) => ({
    id: pitch.id,
    songTitle: pitch.song.title,
    songUrl: pitch.song.url,
    tags: pitch.tags,
    description: pitch.description,
    organizationId: pitch.organizationId,
    organizationName: pitch.organization.name,
    managerName: pitch.manager.name,
    createdAt: pitch.createdAt.toISOString()
  }));

  res.json({ success: true, pitches: formattedPitches });
});

// POST /api/users/songs (moved from /api/songs)
app.post('/api/users/songs', requireAuth, validate(SongSchema), async (req: AuthRequest, res: Response) => {
  const { title, url } = req.body;
  const userId = req.user!.id;

  // Get user's songwriter organizations
  const songwriterOrgs = await prisma.organizationSongwriter.findMany({
    where: { userId }
  });

  if (songwriterOrgs.length === 0) {
    return res.status(403).json({ error: 'User is not a songwriter in any organization' });
  }

  // Use the first organization (in a real app, user might specify which org)
  const organizationId = songwriterOrgs[0].organizationId;

  const song = await prisma.song.create({
    data: {
      title,
      url,
      authorId: userId,
      organizationId
    }
  });

  res.json({ success: true, id: song.id });
});

// Organization management endpoints
// POST /api/organizations/:orgId/songwriters
app.post('/api/organizations/:orgId/songwriters', requireAuth, validate(InviteUserSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { email, role, profession } = req.body;

  // Check if requester is manager of this organization
  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden - Only managers can invite users to their organization' });
  }

  // Validate profession is provided for artist role
  if (role === 'artist' && !profession) {
    return res.status(400).json({ error: 'Profession is required for artist role' });
  }

  // Check if organization exists
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) {
    return res.status(404).json({ error: 'Organization not found' });
  }

  // Map role string to enum
  const roleEnum = role.toUpperCase() as 'MANAGER' | 'SONGWRITER' | 'ARTIST';

  // Create invitation (works for both registered and unknown users)
  await prisma.invitation.create({
    data: {
      email,
      inviterId: req.user!.id,
      organizationId: orgId,
      role: roleEnum,
      artists_profession: role === 'artist' ? profession : null
    }
  });

  res.json({ success: true, message: `User invited successfully as ${role}` });
});

// DELETE /api/organizations/:orgId/songwriters/:userId
app.delete('/api/organizations/:orgId/songwriters/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.organizationSongwriter.deleteMany({
    where: {
      userId,
      organizationId: orgId
    }
  });

  res.json({ success: true, message: 'Songwriter removed successfully' });
});

// POST /api/organizations/:orgId/artists
app.post('/api/organizations/:orgId/artists', requireAuth, validate(AddArtistSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { email, profession } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  await prisma.organizationArtist.create({
    data: {
      userId: user.id,
      organizationId: orgId,
      profession
    }
  });

  res.json({ success: true, message: 'Artist added successfully' });
});

// PATCH /api/organizations/:orgId/artists/:userId
app.patch('/api/organizations/:orgId/artists/:userId', requireAuth, validate(EditArtistSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };
  const { profession } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.organizationArtist.updateMany({
    where: {
      userId,
      organizationId: orgId
    },
    data: {
      profession
    }
  });

  res.json({ success: true, message: 'Artist updated successfully' });
});

// DELETE /api/organizations/:orgId/artists/:userId
app.delete('/api/organizations/:orgId/artists/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.organizationArtist.deleteMany({
    where: {
      userId,
      organizationId: orgId
    }
  });

  res.json({ success: true, message: 'Artist removed successfully' });
});

// POST /api/organizations/:orgId/managers
app.post('/api/organizations/:orgId/managers', requireAuth, validate(AddManagerSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { email } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  await prisma.organization.update({
    where: { id: orgId },
    data: {
      managers: {
        connect: { id: user.id }
      }
    }
  });

  res.json({ success: true, message: 'Manager added successfully' });
});

// DELETE /api/organizations/:orgId/managers/:userId
app.delete('/api/organizations/:orgId/managers/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.organization.update({
    where: { id: orgId },
    data: {
      managers: {
        disconnect: { id: userId }
      }
    }
  });

  res.json({ success: true, message: 'Manager removed successfully' });
});

// GET /api/organizations/:orgId/users
app.get('/api/organizations/:orgId/users', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const queryResult = ListUsersQuerySchema.safeParse(req.query);
  if (!queryResult.success) {
    return res.status(400).json({ error: queryResult.error.issues });
  }

  const { role, email, name, sortBy = 'name', sortOrder = 'asc' } = queryResult.data;
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: {
      managers: true,
      songwriters: {
        include: { user: true }
      },
      artists: {
        include: { user: true }
      }
    }
  });

  if (!org) {
    return res.status(404).json({ error: 'Organization not found' });
  }

  const usersMap = new Map();

  org.managers.forEach((user: any) => {
    if (!usersMap.has(user.id)) {
      usersMap.set(user.id, {
        id: user.id,
        name: user.name,
        email: user.email,
        roles: []
      });
    }
    usersMap.get(user.id).roles.push('manager');
  });

  org.songwriters.forEach((sw: any) => {
    if (!usersMap.has(sw.user.id)) {
      usersMap.set(sw.user.id, {
        id: sw.user.id,
        name: sw.user.name,
        email: sw.user.email,
        roles: []
      });
    }
    usersMap.get(sw.user.id).roles.push('songwriter');
  });

  org.artists.forEach((artist: any) => {
    if (!usersMap.has(artist.user.id)) {
      usersMap.set(artist.user.id, {
        id: artist.user.id,
        name: artist.user.name,
        email: artist.user.email,
        roles: [],
        profession: artist.profession
      });
    } else {
      usersMap.get(artist.user.id).profession = artist.profession;
    }
    usersMap.get(artist.user.id).roles.push('artist');
  });

  let users = Array.from(usersMap.values());

  if (role && role !== 'all') {
    users = users.filter(user => user.roles.includes(role));
  }

  if (email) {
    users = users.filter(user => user.email.toLowerCase().includes(email.toLowerCase()));
  }

  if (name) {
    users = users.filter(user => user.name.toLowerCase().includes(name.toLowerCase()));
  }

  users.sort((a, b) => {
    const aVal = sortBy === 'email' ? a.email : a.name;
    const bVal = sortBy === 'email' ? b.email : b.name;
    
    if (sortOrder === 'asc') {
      return aVal.localeCompare(bVal);
    } else {
      return bVal.localeCompare(aVal);
    }
  });

  res.json({ success: true, users });
});

// GET /api/organizations/:orgId/songs
app.get('/api/organizations/:orgId/songs', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const queryResult = ListSongsQuerySchema.safeParse(req.query);
  if (!queryResult.success) {
    return res.status(400).json({ error: queryResult.error.issues });
  }

  const { title, authorName, sortBy = 'title', sortOrder = 'asc' } = queryResult.data;

  let songs = await prisma.song.findMany({
    where: {
      organizationId: orgId,
      ...(title && { title: { contains: title } }),
      ...(authorName && { author: { name: { contains: authorName } } })
    },
    include: {
      author: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  // Sort songs
  songs.sort((a: any, b: any) => {
    const aVal = sortBy === 'title' ? a.title : a.author.name;
    const bVal = sortBy === 'title' ? b.title : b.author.name;
    
    if (sortOrder === 'asc') {
      return aVal.localeCompare(bVal);
    } else {
      return bVal.localeCompare(aVal);
    }
  });

  const formattedSongs = songs.map((song: any) => ({
    id: song.id,
    title: song.title,
    url: song.url,
    authorId: song.authorId,
    authorName: song.author.name
  }));

  res.json({ success: true, songs: formattedSongs });
});

// DELETE /api/organizations/:orgId/songs/:songId
app.delete('/api/organizations/:orgId/songs/:songId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const songId = req.params.songId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify song belongs to this organization
  const song = await prisma.song.findFirst({
    where: {
      id: songId,
      organizationId: orgId
    }
  });

  if (!song) {
    return res.status(404).json({ error: 'Song not found in this organization' });
  }

  await prisma.song.delete({
    where: { id: songId }
  });

  res.json({ success: true, message: 'Song removed successfully' });
});

// POST /api/organizations/:orgId/pitches
app.post('/api/organizations/:orgId/pitches', requireAuth, validate(CreatePitchSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { songId, tags, description, targetArtistIds, targetOrganizationIds } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify song belongs to this organization
  const song = await prisma.song.findFirst({
    where: {
      id: songId,
      organizationId: orgId
    }
  });

  if (!song) {
    return res.status(404).json({ error: 'Song not found in this organization' });
  }

  const pitch = await prisma.pitch.create({
    data: {
      songId,
      tags,
      description,
      organizationId: orgId,
      managerId: req.user!.id,
      targetArtists: {
        connect: targetArtistIds.map((id: string) => ({ id }))
      },
      ...(targetOrganizationIds && {
        targetOrganizations: {
          connect: targetOrganizationIds.map((id: string) => ({ id }))
        }
      })
    }
  });

  res.json({ success: true, pitchId: pitch.id });
});

// GET /api/organizations/:orgId/pitches
app.get('/api/organizations/:orgId/pitches', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const pitches = await prisma.pitch.findMany({
    where: {
      organizationId: orgId
    },
    include: {
      song: true,
      organization: true,
      manager: true,
      targetArtists: {
        select: {
          id: true,
          name: true,
          email: true
        }
      },
      targetOrganizations: {
        select: {
          id: true,
          name: true
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  const formattedPitches = pitches.map((pitch: any) => ({
    id: pitch.id,
    songId: pitch.songId,
    songTitle: pitch.song.title,
    songUrl: pitch.song.url,
    tags: pitch.tags,
    description: pitch.description,
    organizationId: pitch.organizationId,
    organizationName: pitch.organization.name,
    managerId: pitch.managerId,
    managerName: pitch.manager.name,
    targetArtists: pitch.targetArtists,
    targetOrganizations: pitch.targetOrganizations,
    createdAt: pitch.createdAt.toISOString()
  }));

  res.json({ success: true, pitches: formattedPitches });
});

// PATCH /api/organizations/:orgId/pitches/:pitchId
app.patch('/api/organizations/:orgId/pitches/:pitchId', requireAuth, validate(EditPitchSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const pitchId = req.params.pitchId as string;
  const { tags, description, targetArtistIds, targetOrganizationIds } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify pitch belongs to this organization
  const pitch = await prisma.pitch.findFirst({
    where: {
      id: pitchId,
      organizationId: orgId
    }
  });

  if (!pitch) {
    return res.status(404).json({ error: 'Pitch not found in this organization' });
  }

  const updateData: any = {};
  if (tags !== undefined) updateData.tags = tags;
  if (description !== undefined) updateData.description = description;

  // Handle target artists update
  if (targetArtistIds !== undefined) {
    updateData.targetArtists = {
      set: targetArtistIds.map((id: string) => ({ id }))
    };
  }

  // Handle target organizations update
  if (targetOrganizationIds !== undefined) {
    updateData.targetOrganizations = {
      set: targetOrganizationIds.map((id: string) => ({ id }))
    };
  }

  await prisma.pitch.update({
    where: { id: pitchId },
    data: updateData
  });

  res.json({ success: true, message: 'Pitch updated successfully' });
});

// DELETE /api/organizations/:orgId/pitches/:pitchId
app.delete('/api/organizations/:orgId/pitches/:pitchId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const pitchId = req.params.pitchId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify pitch belongs to this organization
  const pitch = await prisma.pitch.findFirst({
    where: {
      id: pitchId,
      organizationId: orgId
    }
  });

  if (!pitch) {
    return res.status(404).json({ error: 'Pitch not found in this organization' });
  }

  await prisma.pitch.delete({
    where: { id: pitchId }
  });

  res.json({ success: true, message: 'Pitch deleted successfully' });
});

// --- ORGANIZATION MANAGEMENT ENDPOINTS ---

app.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
  console.log('Docs available at http://localhost:3000/docs');
});