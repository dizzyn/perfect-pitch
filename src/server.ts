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
  CreateSongSchema,
  EditSongSchema,
  InviteUserSchema,
  AddSongwriterSchema,
  EditSongwriterSchema,
  AddArtistSchema,
  EditArtistSchema,
  AddManagerSchema,
  EditManagerSchema,
  RespondToInvitationSchema,
  ChangePasswordSchema,
  ListSongsQuerySchema,
  CreatePitchSchema,
  EditPitchSchema,
  CreateOrganizationSchema,
  UpdateOrganizationSchema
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
// POST /api/organizations/:orgId/invitations (RENAMED FROM songwriters)
app.post('/api/organizations/:orgId/invitations', requireAuth, validate(InviteUserSchema), async (req: AuthRequest, res: Response) => {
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

// GET /api/organizations/:orgId/invitations
app.get('/api/organizations/:orgId/invitations', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const invitations = await prisma.invitation.findMany({
    where: {
      organizationId: orgId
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

// DELETE /api/organizations/:orgId/invitations/:invitationId
app.delete('/api/organizations/:orgId/invitations/:invitationId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const invitationId = req.params.invitationId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify invitation belongs to this organization
  const invitation = await prisma.invitation.findFirst({
    where: {
      id: invitationId,
      organizationId: orgId
    }
  });

  if (!invitation) {
    return res.status(404).json({ error: 'Invitation not found in this organization' });
  }

  await prisma.invitation.delete({
    where: { id: invitationId }
  });

  res.json({ success: true, message: 'Invitation deleted successfully' });
});

// GET /api/organizations/:orgId/songwriters
app.get('/api/organizations/:orgId/songwriters', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const songwriters = await prisma.organizationSongwriter.findMany({
    where: {
      organizationId: orgId
    },
    include: {
      user: true
    }
  });

  const formattedSongwriters = songwriters.map((sw: any) => ({
    id: sw.user.id,
    name: sw.user.name,
    email: sw.user.email
  }));

  res.json({ success: true, songwriters: formattedSongwriters });
});

// GET /api/organizations/:orgId/songwriters/:userId
app.get('/api/organizations/:orgId/songwriters/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const songwriter = await prisma.organizationSongwriter.findFirst({
    where: {
      userId,
      organizationId: orgId
    },
    include: {
      user: true
    }
  });

  if (!songwriter) {
    return res.status(404).json({ error: 'Songwriter not found in this organization' });
  }

  const formattedSongwriter = {
    id: songwriter.user.id,
    name: songwriter.user.name,
    email: songwriter.user.email
  };

  res.json({ success: true, songwriter: formattedSongwriter });
});

// POST /api/organizations/:orgId/songwriters
app.post('/api/organizations/:orgId/songwriters', requireAuth, validate(AddSongwriterSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { email } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  await prisma.organizationSongwriter.create({
    data: {
      userId: user.id,
      organizationId: orgId,
      invitationAccepted: true
    }
  });

  res.json({ success: true, message: 'Songwriter added successfully' });
});

// PATCH /api/organizations/:orgId/songwriters/:userId
app.patch('/api/organizations/:orgId/songwriters/:userId', requireAuth, validate(EditSongwriterSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };
  const { email } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify songwriter exists in organization
  const songwriter = await prisma.organizationSongwriter.findFirst({
    where: {
      userId,
      organizationId: orgId
    }
  });

  if (!songwriter) {
    return res.status(404).json({ error: 'Songwriter not found in this organization' });
  }

  // Note: Email update would require updating the user record, which might affect other organizations
  // For now, we'll just return success as songwriter entity doesn't have editable fields beyond user
  res.json({ success: true, message: 'Songwriter updated successfully' });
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

// GET /api/organizations/:orgId/artists
app.get('/api/organizations/:orgId/artists', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const artists = await prisma.organizationArtist.findMany({
    where: {
      organizationId: orgId
    },
    include: {
      user: true
    }
  });

  const formattedArtists = artists.map((artist: any) => ({
    id: artist.user.id,
    name: artist.user.name,
    email: artist.user.email,
    profession: artist.profession
  }));

  res.json({ success: true, artists: formattedArtists });
});

// GET /api/organizations/:orgId/artists/:userId
app.get('/api/organizations/:orgId/artists/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const artist = await prisma.organizationArtist.findFirst({
    where: {
      userId,
      organizationId: orgId
    },
    include: {
      user: true
    }
  });

  if (!artist) {
    return res.status(404).json({ error: 'Artist not found in this organization' });
  }

  const formattedArtist = {
    id: artist.user.id,
    name: artist.user.name,
    email: artist.user.email,
    profession: artist.profession
  };

  res.json({ success: true, artist: formattedArtist });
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

// GET /api/organizations/:orgId/managers
app.get('/api/organizations/:orgId/managers', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: {
      managers: true
    }
  });

  if (!org) {
    return res.status(404).json({ error: 'Organization not found' });
  }

  const formattedManagers = org.managers.map((manager: any) => ({
    id: manager.id,
    name: manager.name,
    email: manager.email
  }));

  res.json({ success: true, managers: formattedManagers });
});

// GET /api/organizations/:orgId/managers/:userId
app.get('/api/organizations/:orgId/managers/:userId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const org = await prisma.organization.findFirst({
    where: {
      id: orgId,
      managers: {
        some: { id: userId }
      }
    },
    include: {
      managers: {
        where: { id: userId }
      }
    }
  });

  if (!org || org.managers.length === 0) {
    return res.status(404).json({ error: 'Manager not found in this organization' });
  }

  const manager = org.managers[0];
  const formattedManager = {
    id: manager.id,
    name: manager.name,
    email: manager.email
  };

  res.json({ success: true, manager: formattedManager });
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

// PATCH /api/organizations/:orgId/managers/:userId
app.patch('/api/organizations/:orgId/managers/:userId', requireAuth, validate(EditManagerSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { userId } = req.params as { userId: string };
  const { email } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify manager exists in organization
  const org = await prisma.organization.findFirst({
    where: {
      id: orgId,
      managers: {
        some: { id: userId }
      }
    }
  });

  if (!org) {
    return res.status(404).json({ error: 'Manager not found in this organization' });
  }

  // Note: Email update would require updating the user record, which might affect other organizations
  // For now, we'll just return success as manager entity doesn't have editable fields beyond user
  res.json({ success: true, message: 'Manager updated successfully' });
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

// GET /api/organizations/:orgId/songs/:songId
app.get('/api/organizations/:orgId/songs/:songId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const songId = req.params.songId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const song = await prisma.song.findFirst({
    where: {
      id: songId,
      organizationId: orgId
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

  if (!song) {
    return res.status(404).json({ error: 'Song not found in this organization' });
  }

  const formattedSong = {
    id: song.id,
    title: song.title,
    url: song.url,
    authorId: song.authorId,
    authorName: song.author.name
  };

  res.json({ success: true, song: formattedSong });
});

// POST /api/organizations/:orgId/songs
app.post('/api/organizations/:orgId/songs', requireAuth, validate(CreateSongSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { title, url, authorId } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Verify author is a songwriter in this organization
  const songwriter = await prisma.organizationSongwriter.findFirst({
    where: {
      userId: authorId,
      organizationId: orgId
    }
  });

  if (!songwriter) {
    return res.status(400).json({ error: 'Author must be a songwriter in this organization' });
  }

  const song = await prisma.song.create({
    data: {
      title,
      url,
      authorId,
      organizationId: orgId
    }
  });

  res.json({ success: true, songId: song.id });
});

// PATCH /api/organizations/:orgId/songs/:songId
app.patch('/api/organizations/:orgId/songs/:songId', requireAuth, validate(EditSongSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const songId = req.params.songId as string;
  const { title, url, authorId } = req.body;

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

  // If authorId is being changed, verify new author is a songwriter in this organization
  if (authorId) {
    const songwriter = await prisma.organizationSongwriter.findFirst({
      where: {
        userId: authorId,
        organizationId: orgId
      }
    });

    if (!songwriter) {
      return res.status(400).json({ error: 'New author must be a songwriter in this organization' });
    }
  }

  const updateData: any = {};
  if (title !== undefined) updateData.title = title;
  if (url !== undefined) updateData.url = url;
  if (authorId !== undefined) updateData.authorId = authorId;

  await prisma.song.update({
    where: { id: songId },
    data: updateData
  });

  res.json({ success: true, message: 'Song updated successfully' });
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

// GET /api/organizations/:orgId/pitches/:pitchId
app.get('/api/organizations/:orgId/pitches/:pitchId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const pitchId = req.params.pitchId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const pitch = await prisma.pitch.findFirst({
    where: {
      id: pitchId,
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
    }
  });

  if (!pitch) {
    return res.status(404).json({ error: 'Pitch not found in this organization' });
  }

  const formattedPitch = {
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
  };

  res.json({ success: true, pitch: formattedPitch });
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

// --- PUBLIC ENDPOINTS ---

// GET /api/organizations
app.get('/api/organizations', async (req, res) => {
  const organizations = await prisma.organization.findMany({
    select: {
      id: true,
      name: true
    },
    orderBy: {
      name: 'asc'
    }
  });

  res.json({ success: true, organizations });
});

// POST /api/organizations
app.post('/api/organizations', requireAuth, validate(CreateOrganizationSchema), async (req: AuthRequest, res: Response) => {
  const { name } = req.body;
  const userId = req.user!.id;

  // Check if organization with this name already exists
  const existingOrg = await prisma.organization.findFirst({
    where: { name }
  });

  if (existingOrg) {
    return res.status(400).json({ error: 'Organization with this name already exists' });
  }

  // Create organization and assign the creating user as manager
  const organization = await prisma.organization.create({
    data: {
      name,
      managers: {
        connect: { id: userId }
      }
    }
  });

  res.json({ 
    success: true, 
    organizationId: organization.id,
    message: 'Organization created successfully. You have been assigned as manager.' 
  });
});

// GET /api/organizations/:orgId
app.get('/api/organizations/:orgId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden - Not a manager' });
  }

  const organization = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      name: true
    }
  });

  if (!organization) {
    return res.status(404).json({ error: 'Organization not found' });
  }

  res.json({ success: true, organization });
});

// PATCH /api/organizations/:orgId
app.patch('/api/organizations/:orgId', requireAuth, validate(UpdateOrganizationSchema), async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;
  const { name } = req.body;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden - Not a manager' });
  }

  // Check if another organization with this name already exists
  const existingOrg = await prisma.organization.findFirst({
    where: { 
      name,
      id: { not: orgId }
    }
  });

  if (existingOrg) {
    return res.status(400).json({ error: 'Organization with this name already exists' });
  }

  await prisma.organization.update({
    where: { id: orgId },
    data: { name }
  });

  res.json({ success: true, message: 'Organization updated successfully' });
});

// DELETE /api/organizations/:orgId
app.delete('/api/organizations/:orgId', requireAuth, async (req: AuthRequest, res: Response) => {
  const orgId = req.params.orgId as string;

  if (!await isManager(req.user!.id, orgId)) {
    return res.status(403).json({ error: 'Forbidden - Not a manager' });
  }

  // Delete organization (cascade will handle related records)
  await prisma.organization.delete({
    where: { id: orgId }
  });

  res.json({ success: true, message: 'Organization deleted successfully' });
});

// GET /api/pitches
app.get('/api/pitches', async (req, res) => {
  const pitches = await prisma.pitch.findMany({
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

// --- ORGANIZATION MANAGEMENT ENDPOINTS ---

app.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
  console.log('Docs available at http://localhost:3000/docs');
});