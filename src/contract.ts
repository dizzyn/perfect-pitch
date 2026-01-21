import { z } from 'zod';
import { extendZodWithOpenApi, OpenAPIRegistry, RouteConfig } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

// --- AUTH SCHEMAS ---

export const SignUpSchema = registry.register(
  'SignUp',
  z.object({
    email: z.string().email().openapi({ example: 'user@example.com', description: 'User email' }),
    password: z.string().min(8).openapi({ example: 'password123', description: 'User password (min 8 characters)' }),
    name: z.string().min(1).openapi({ example: 'John Doe', description: 'User name' }),
  })
);

export const SignInSchema = registry.register(
  'SignIn',
  z.object({
    email: z.string().email().openapi({ example: 'user@example.com', description: 'User email' }),
    password: z.string().openapi({ example: 'password123', description: 'User password' }),
  })
);

// --- SCHEMAS ---

export const OrganizationResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const CreateOrganizationSchema = z.object({
  name: z.string().min(1).openapi({ example: 'Abbey Road Studios', description: 'Organization name' }),
});

export const UpdateOrganizationSchema = z.object({
  name: z.string().min(1).openapi({ example: 'Abbey Road Studios', description: 'Organization name' }),
});

export const SongSchema = z.object({
  title: z.string().min(1).openapi({ example: 'Bohemian Rhapsody', description: 'Song title' }),
  url: z.string().url().openapi({ example: 'https://cdn.example.com/song.mp3' }),
});

export const CreateSongSchema = z.object({
  title: z.string().min(1).openapi({ example: 'Bohemian Rhapsody', description: 'Song title' }),
  url: z.string().url().openapi({ example: 'https://cdn.example.com/song.mp3', description: 'Song URL' }),
  authorId: z.string().openapi({ example: 'cuid123', description: 'Author (songwriter) user ID' }),
});

export const EditSongSchema = z.object({
  title: z.string().min(1).optional().openapi({ example: 'Bohemian Rhapsody', description: 'Song title' }),
  url: z.string().url().optional().openapi({ example: 'https://cdn.example.com/song.mp3', description: 'Song URL' }),
  authorId: z.string().optional().openapi({ example: 'cuid123', description: 'Author (songwriter) user ID' }),
});

export const InviteUserSchema = z.object({
  email: z.string().email().openapi({ example: 'user@example.com', description: 'Email of invited user (registered or unknown)' }),
  role: z.enum(['manager', 'songwriter', 'artist']).openapi({ example: 'songwriter', description: 'User role in organization' }),
  profession: z.string().optional().openapi({ example: 'Guitarist', description: 'Profession (required only for artist role)' }),
});

// Songwriter schemas
export const AddSongwriterSchema = z.object({
  email: z.string().email().openapi({ example: 'songwriter@example.com', description: 'Songwriter email' }),
});

export const EditSongwriterSchema = z.object({
  email: z.string().email().optional().openapi({ example: 'newsongwriter@example.com', description: 'Updated songwriter email' }),
});

// Artist schemas
export const AddArtistSchema = z.object({
  email: z.string().email().openapi({ example: 'artist@example.com', description: 'Artist email' }),
  profession: z.string().min(1).openapi({ example: 'Guitarist', description: 'Artist profession' }),
});

export const EditArtistSchema = z.object({
  profession: z.string().min(1).openapi({ example: 'Vocalist', description: 'New artist profession' }),
});

// Manager schemas
export const AddManagerSchema = z.object({
  email: z.string().email().openapi({ example: 'manager@example.com', description: 'Manager email' }),
});

export const EditManagerSchema = z.object({
  email: z.string().email().optional().openapi({ example: 'newmanager@example.com', description: 'Updated manager email' }),
});

export const RespondToInvitationSchema = z.object({
  accept: z.boolean().openapi({ example: true, description: 'True to accept, false to reject invitation' }),
});

export const ChangePasswordSchema = z.object({
  oldPassword: z.string().min(1).openapi({ example: 'oldpassword123', description: 'Current password' }),
  newPassword: z.string().min(8).openapi({ example: 'newpassword123', description: 'New password (min 8 characters)' }),
});

export const InvitationResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.string(),
  profession: z.string().nullable(),
  organizationId: z.string(),
  organizationName: z.string(),
  inviterName: z.string(),
  createdAt: z.string(),
});

export const UserOrganizationRoleSchema = z.object({
  organizationId: z.string(),
  organizationName: z.string(),
  roles: z.array(z.string()),
  profession: z.string().optional(),
});

export const PitchResponseSchema = z.object({
  id: z.string(),
  songTitle: z.string(),
  songUrl: z.string(),
  tags: z.string(),
  description: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  managerName: z.string(),
  createdAt: z.string(),
});

export const ListSongsQuerySchema = z.object({
  title: z.string().optional().openapi({ 
    example: 'Bohemian', 
    description: 'Filter by song title (partial match)' 
  }),
  authorName: z.string().optional().openapi({ 
    example: 'John', 
    description: 'Filter by author name (partial match)' 
  }),
  sortBy: z.enum(['title', 'author']).optional().openapi({ 
    example: 'title', 
    description: 'Sort by title or author' 
  }),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc').openapi({ 
    example: 'asc', 
    description: 'Sort direction' 
  }),
});

export const SongResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  authorId: z.string(),
  authorName: z.string(),
});

export const CreatePitchSchema = z.object({
  songId: z.string().openapi({ example: 'cmkio6lqs0000y93sz3hm73u6', description: 'Song ID' }),
  tags: z.string().openapi({ example: 'rock, energetic', description: 'Tags for pitch' }),
  description: z.string().openapi({ example: 'Perfect for summer festival', description: 'Pitch description' }),
  targetArtistIds: z.array(z.string()).openapi({ example: ['user1', 'user2'], description: 'Target artist IDs' }),
  targetOrganizationIds: z.array(z.string()).optional().openapi({ example: ['org1', 'org2'], description: 'Target organization IDs (optional)' }),
});

export const EditPitchSchema = z.object({
  tags: z.string().optional().openapi({ example: 'rock, energetic', description: 'Tags for pitch' }),
  description: z.string().optional().openapi({ example: 'Perfect for summer festival', description: 'Pitch description' }),
  targetArtistIds: z.array(z.string()).optional().openapi({ example: ['user1', 'user2'], description: 'Target artist IDs' }),
  targetOrganizationIds: z.array(z.string()).optional().openapi({ example: ['org1', 'org2'], description: 'Target organization IDs' }),
});

export const PitchDetailResponseSchema = z.object({
  id: z.string(),
  songId: z.string(),
  songTitle: z.string(),
  songUrl: z.string(),
  tags: z.string(),
  description: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  managerId: z.string(),
  managerName: z.string(),
  targetArtists: z.array(z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
  })),
  targetOrganizations: z.array(z.object({
    id: z.string(),
    name: z.string(),
  })),
  createdAt: z.string(),
});

export const UserResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  roles: z.array(z.string()).openapi({ description: 'User roles in organization' }),
  profession: z.string().optional().openapi({ description: 'Profession (only for artists)' }),
});

export const SongwriterResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
});

export const ArtistResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  profession: z.string(),
});

export const ManagerResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
});

// --- FACTORY FUNCTIONS ---

const bearerAuth = registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

// Common response schemas
const successResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: z.object({ success: z.boolean(), message: z.string() }),
    },
  },
});

const successResponseWithData = (description: string, dataSchema: z.ZodTypeAny) => ({
  description,
  content: {
    'application/json': {
      schema: dataSchema,
    },
  },
});

const standardResponses = {
  200: successResponse('Operation successful'),
  401: { description: 'Unauthorized' },
  403: { description: 'Forbidden - Not a manager' },
};

// Factory for organization endpoints
const registerOrgEndpoint = (config: {
  method: 'post' | 'patch' | 'delete' | 'get';
  path: string;
  summary: string;
  description: string;
  bodySchema?: z.ZodTypeAny;
  querySchema?: z.ZodTypeAny;
  hasUserId?: boolean;
  successDescription?: string;
  responseSchema?: z.ZodTypeAny;
}) => {
  let params;
  
  // Determine params based on path
  if (config.path.includes('{pitchId}')) {
    params = z.object({ orgId: z.string(), pitchId: z.string() });
  } else if (config.path.includes('{songId}')) {
    params = z.object({ orgId: z.string(), songId: z.string() });
  } else if (config.path.includes('{invitationId}')) {
    params = z.object({ orgId: z.string(), invitationId: z.string() });
  } else if (config.hasUserId) {
    params = z.object({ orgId: z.string(), userId: z.string() });
  } else {
    params = z.object({ orgId: z.string() });
  }

  const request: any = { params };
  
  if (config.bodySchema) {
    request.body = {
      content: {
        'application/json': {
          schema: config.bodySchema,
        },
      },
    };
  }

  if (config.querySchema) {
    request.query = config.querySchema;
  }

  const responses = config.responseSchema
    ? {
        200: successResponseWithData(config.successDescription || 'Operation successful', config.responseSchema),
        401: { description: 'Unauthorized' },
        403: { description: 'Forbidden - Not a manager' },
      }
    : {
        ...standardResponses,
        200: successResponse(config.successDescription || 'Operation successful'),
      };

  registry.registerPath({
    method: config.method,
    path: config.path,
    summary: config.summary,
    description: config.description,
    tags: ['Organization Management'],
    security: [{ [bearerAuth.name]: [] }],
    request,
    responses,
  });
};

// --- ENDPOINT REGISTRATION ---

// --- PUBLIC ENDPOINTS ---

registry.registerPath({
  method: 'get',
  path: '/api/organizations',
  summary: 'List all organizations',
  description: 'Public endpoint to list all organizations.',
  tags: ['Public'],
  responses: {
    200: successResponseWithData('Organizations retrieved successfully', z.object({
      success: z.boolean(),
      organizations: z.array(OrganizationResponseSchema)
    })),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/organizations',
  summary: 'Create a new organization',
  description: 'Managers can create a new organization and are automatically assigned to it.',
  tags: ['Organization Management'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateOrganizationSchema,
        },
      },
    },
  },
  responses: {
    200: successResponseWithData('Organization created successfully', z.object({
      success: z.boolean(),
      organizationId: z.string(),
      message: z.string()
    })),
    401: { description: 'Unauthorized' },
    400: { description: 'Invalid input' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/organizations/{orgId}',
  summary: 'Get organization details',
  description: 'Get details of a specific organization.',
  tags: ['Organization Management'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    params: z.object({ orgId: z.string() }),
  },
  responses: {
    200: successResponseWithData('Organization retrieved successfully', z.object({
      success: z.boolean(),
      organization: OrganizationResponseSchema
    })),
    401: { description: 'Unauthorized' },
    403: { description: 'Forbidden - Not a manager' },
    404: { description: 'Organization not found' },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/organizations/{orgId}',
  summary: 'Update organization',
  description: 'Manager can update organization details.',
  tags: ['Organization Management'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    params: z.object({ orgId: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: UpdateOrganizationSchema,
        },
      },
    },
  },
  responses: {
    200: successResponse('Organization updated successfully'),
    401: { description: 'Unauthorized' },
    403: { description: 'Forbidden - Not a manager' },
    404: { description: 'Organization not found' },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/organizations/{orgId}',
  summary: 'Delete organization',
  description: 'Manager can delete their organization.',
  tags: ['Organization Management'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    params: z.object({ orgId: z.string() }),
  },
  responses: {
    200: successResponse('Organization deleted successfully'),
    401: { description: 'Unauthorized' },
    403: { description: 'Forbidden - Not a manager' },
    404: { description: 'Organization not found' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/pitches',
  summary: 'List all pitches',
  description: 'Public endpoint to list all pitches.',
  tags: ['Public'],
  responses: {
    200: successResponseWithData('Pitches retrieved successfully', z.object({
      success: z.boolean(),
      pitches: z.array(PitchResponseSchema)
    })),
  },
});

// Auth endpoints
registry.registerPath({
  method: 'post',
  path: '/api/auth/sign-up/email',
  summary: 'Register new user',
  description: 'Create a new user account with email and password.',
  tags: ['Authentication'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: SignUpSchema,
        },
      },
    },
  },
  responses: {
    200: successResponseWithData('User registered successfully', z.object({ 
      user: z.object({ id: z.string(), email: z.string(), name: z.string() }),
      token: z.string()
    })),
    400: { description: 'Invalid input or user already exists' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/auth/sign-in/email',
  summary: 'Sign in user',
  description: 'Authenticate user with email and password.',
  tags: ['Authentication'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: SignInSchema,
        },
      },
    },
  },
  responses: {
    200: successResponseWithData('User signed in successfully', z.object({ 
      user: z.object({ id: z.string(), email: z.string(), name: z.string() }),
      token: z.string()
    })),
    401: { description: 'Invalid credentials' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/auth/sign-out',
  summary: 'Sign out user',
  description: 'End the current user session.',
  tags: ['Authentication'],
  security: [{ [bearerAuth.name]: [] }],
  responses: {
    200: successResponse('User signed out successfully'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/auth/change-password',
  summary: 'Change user password',
  description: 'User can change their password. Requires entering current password.',
  tags: ['Authentication'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: ChangePasswordSchema,
        },
      },
    },
  },
  responses: {
    200: successResponse('Password changed successfully'),
    401: { description: 'Unauthorized or incorrect old password' },
  },
});

// --- USER INTERACTIONS ---

registry.registerPath({
  method: 'get',
  path: '/api/users/invitations',
  summary: 'List user invitations',
  description: 'User can view list of their invitations to organizations.',
  tags: ['User interactions'],
  security: [{ [bearerAuth.name]: [] }],
  responses: {
    200: successResponseWithData('Invitations retrieved successfully', z.object({
      success: z.boolean(),
      invitations: z.array(InvitationResponseSchema)
    })),
    401: { description: 'Unauthorized' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/users/invitations/{invitationId}/respond',
  summary: 'Accept or reject invitation',
  description: 'User can accept or reject invitation to organization. Only user with matching email can respond to invitation.',
  tags: ['User interactions'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    params: z.object({ invitationId: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: RespondToInvitationSchema,
        },
      },
    },
  },
  responses: {
    200: successResponse('Invitation response processed successfully'),
    401: { description: 'Unauthorized' },
    403: { description: 'Forbidden - This invitation is not for you' },
    404: { description: 'Invitation not found' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/users/organizations',
  summary: 'List user organizations and roles',
  description: 'User can view list of all organizations where they have a role, including information about their roles.',
  tags: ['User interactions'],
  security: [{ [bearerAuth.name]: [] }],
  responses: {
    200: successResponseWithData('Organizations retrieved successfully', z.object({
      success: z.boolean(),
      organizations: z.array(UserOrganizationRoleSchema)
    })),
    401: { description: 'Unauthorized' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/users/pitches',
  summary: 'List pitches where user is target artist or song author',
  description: 'User can view all pitches where they are listed as target artist or where they are the author of the pitched song.',
  tags: ['User interactions'],
  security: [{ [bearerAuth.name]: [] }],
  responses: {
    200: successResponseWithData('Pitches retrieved successfully', z.object({
      success: z.boolean(),
      pitches: z.array(PitchResponseSchema)
    })),
    401: { description: 'Unauthorized' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/users/songs',
  summary: 'Upload a new song',
  description: 'Songwriter can upload new song to organization.',
  tags: ['User interactions'],
  security: [{ [bearerAuth.name]: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: SongSchema,
        },
      },
    },
  },
  responses: {
    200: successResponseWithData('Song created successfully', z.object({ success: z.boolean(), id: z.string() })),
    401: { description: 'Unauthorized' },
  },
});

// --- ORGANIZATION MANAGEMENT ---

// Invitation management
registerOrgEndpoint({
  method: 'post',
  path: '/api/organizations/{orgId}/invitations',
  summary: 'Invite user to organization',
  description: 'Manager can invite any user (registered or unknown) to their organization with a specified role (manager, songwriter, artist). For artist role, profession can be optionally specified.',
  bodySchema: InviteUserSchema,
  successDescription: 'User invited successfully',
});

registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/invitations',
  summary: 'List organization invitations',
  description: 'Manager can view all pending invitations for their organization.',
  successDescription: 'Invitations list retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    invitations: z.array(InvitationResponseSchema) 
  }),
});

registerOrgEndpoint({
  method: 'delete',
  path: '/api/organizations/{orgId}/invitations/{invitationId}',
  summary: 'Delete invitation',
  description: 'Manager can delete a pending invitation.',
  hasUserId: true,
  successDescription: 'Invitation deleted successfully',
});

// Songwriter management
registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/songwriters',
  summary: 'List organization songwriters',
  description: 'Manager can view list of songwriters in their organization.',
  successDescription: 'Songwriters list retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    songwriters: z.array(SongwriterResponseSchema) 
  }),
});

registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/songwriters/{userId}',
  summary: 'Get songwriter details',
  description: 'Manager can view details of a specific songwriter in their organization.',
  hasUserId: true,
  successDescription: 'Songwriter details retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    songwriter: SongwriterResponseSchema 
  }),
});

registerOrgEndpoint({
  method: 'post',
  path: '/api/organizations/{orgId}/songwriters',
  summary: 'Add songwriter to organization',
  description: 'Manager can add songwriter to organization.',
  bodySchema: AddSongwriterSchema,
  successDescription: 'Songwriter added successfully',
});

registerOrgEndpoint({
  method: 'patch',
  path: '/api/organizations/{orgId}/songwriters/{userId}',
  summary: 'Edit songwriter',
  description: 'Manager can edit songwriter details.',
  bodySchema: EditSongwriterSchema,
  hasUserId: true,
  successDescription: 'Songwriter updated successfully',
});

registerOrgEndpoint({
  method: 'delete',
  path: '/api/organizations/{orgId}/songwriters/{userId}',
  summary: 'Remove songwriter from organization',
  description: 'Manager can remove songwriter from organization.',
  hasUserId: true,
  successDescription: 'Songwriter removed successfully',
});

// Artist management
registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/artists',
  summary: 'List organization artists',
  description: 'Manager can view list of artists in their organization.',
  successDescription: 'Artists list retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    artists: z.array(ArtistResponseSchema) 
  }),
});

registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/artists/{userId}',
  summary: 'Get artist details',
  description: 'Manager can view details of a specific artist in their organization.',
  hasUserId: true,
  successDescription: 'Artist details retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    artist: ArtistResponseSchema 
  }),
});

registerOrgEndpoint({
  method: 'post',
  path: '/api/organizations/{orgId}/artists',
  summary: 'Add artist to organization',
  description: 'Manager can add artist with profession to organization.',
  bodySchema: AddArtistSchema,
  successDescription: 'Artist added successfully',
});

registerOrgEndpoint({
  method: 'patch',
  path: '/api/organizations/{orgId}/artists/{userId}',
  summary: 'Edit artist profession',
  description: 'Manager can edit artist profession.',
  bodySchema: EditArtistSchema,
  hasUserId: true,
  successDescription: 'Artist updated successfully',
});

registerOrgEndpoint({
  method: 'delete',
  path: '/api/organizations/{orgId}/artists/{userId}',
  summary: 'Remove artist from organization',
  description: 'Manager can remove artist from organization.',
  hasUserId: true,
  successDescription: 'Artist removed successfully',
});

// Manager management
registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/managers',
  summary: 'List organization managers',
  description: 'Manager can view list of managers in their organization.',
  successDescription: 'Managers list retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    managers: z.array(ManagerResponseSchema) 
  }),
});

registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/managers/{userId}',
  summary: 'Get manager details',
  description: 'Manager can view details of a specific manager in their organization.',
  hasUserId: true,
  successDescription: 'Manager details retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    manager: ManagerResponseSchema 
  }),
});

registerOrgEndpoint({
  method: 'post',
  path: '/api/organizations/{orgId}/managers',
  summary: 'Add manager to organization',
  description: 'Manager can add another manager to organization.',
  bodySchema: AddManagerSchema,
  successDescription: 'Manager added successfully',
});

registerOrgEndpoint({
  method: 'patch',
  path: '/api/organizations/{orgId}/managers/{userId}',
  summary: 'Edit manager',
  description: 'Manager can edit manager details.',
  bodySchema: EditManagerSchema,
  hasUserId: true,
  successDescription: 'Manager updated successfully',
});

registerOrgEndpoint({
  method: 'delete',
  path: '/api/organizations/{orgId}/managers/{userId}',
  summary: 'Remove manager from organization',
  description: 'Manager can remove another manager from organization.',
  hasUserId: true,
  successDescription: 'Manager removed successfully',
});

// Song management
registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/songs',
  summary: 'List organization songs',
  description: 'Manager can view list of songs in their organization with filtering and sorting.',
  querySchema: ListSongsQuerySchema,
  successDescription: 'Songs list retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    songs: z.array(SongResponseSchema) 
  }),
});

registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/songs/{songId}',
  summary: 'Get song details',
  description: 'Manager can view details of a specific song in their organization.',
  hasUserId: true,
  successDescription: 'Song details retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    song: SongResponseSchema 
  }),
});

registerOrgEndpoint({
  method: 'post',
  path: '/api/organizations/{orgId}/songs',
  summary: 'Create a song',
  description: 'Manager can create a new song in their organization.',
  bodySchema: CreateSongSchema,
  successDescription: 'Song created successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    songId: z.string() 
  }),
});

registerOrgEndpoint({
  method: 'patch',
  path: '/api/organizations/{orgId}/songs/{songId}',
  summary: 'Edit a song',
  description: 'Manager can edit song details.',
  bodySchema: EditSongSchema,
  hasUserId: true,
  successDescription: 'Song updated successfully',
});

registerOrgEndpoint({
  method: 'delete',
  path: '/api/organizations/{orgId}/songs/{songId}',
  summary: 'Remove song from organization',
  description: 'Manager can remove song from organization.',
  hasUserId: true,
  successDescription: 'Song removed successfully',
});

// Pitch management
registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/pitches',
  summary: 'List organization pitches',
  description: 'Manager can view all pitches in their organization.',
  successDescription: 'Pitches list retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    pitches: z.array(PitchDetailResponseSchema) 
  }),
});

registerOrgEndpoint({
  method: 'get',
  path: '/api/organizations/{orgId}/pitches/{pitchId}',
  summary: 'Get pitch details',
  description: 'Manager can view details of a specific pitch.',
  hasUserId: true,
  successDescription: 'Pitch details retrieved successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    pitch: PitchDetailResponseSchema 
  }),
});

registerOrgEndpoint({
  method: 'post',
  path: '/api/organizations/{orgId}/pitches',
  summary: 'Create a pitch',
  description: 'Manager can create pitch for song in organization.',
  bodySchema: CreatePitchSchema,
  successDescription: 'Pitch created successfully',
  responseSchema: z.object({ 
    success: z.boolean(), 
    pitchId: z.string() 
  }),
});

registerOrgEndpoint({
  method: 'patch',
  path: '/api/organizations/{orgId}/pitches/{pitchId}',
  summary: 'Edit a pitch',
  description: 'Manager can edit pitch.',
  bodySchema: EditPitchSchema,
  hasUserId: true,
  successDescription: 'Pitch updated successfully',
});

registerOrgEndpoint({
  method: 'delete',
  path: '/api/organizations/{orgId}/pitches/{pitchId}',
  summary: 'Delete a pitch',
  description: 'Manager can delete pitch.',
  hasUserId: true,
  successDescription: 'Pitch deleted successfully',
});