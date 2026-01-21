import dotenv from 'dotenv';
dotenv.config();

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

const timestamp = Date.now();

interface User {
  email: string;
  password: string;
  name: string;
  token?: string;
  id?: string;
}

const manager: User = {
  email: 'john@example.com',
  password: 'london',
  name: 'John',
};

const songwriter: User = {
  email: `songwriter-${timestamp}@test.com`,
  password: 'password123',
  name: 'Bob Dylan',
};

const artist: User = {
  email: `artist-${timestamp}@test.com`,
  password: 'password123',
  name: 'Freddie Mercury',
};

let orgId: string;
let songId: string;
let pitchId: string;

async function request(method: string, path: string, body?: any, token?: string) {
  const headers: Record<string, string> = { 
    'Content-Type': 'application/json',
    'Origin': BASE_URL,
  };
  if (token) headers['Cookie'] = `better-auth.session_token=${token}`;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  
  // Extract session token from Set-Cookie header if present
  const setCookie = response.headers.get('set-cookie');
  let sessionToken;
  if (setCookie) {
    const match = setCookie.match(/better-auth\.session_token=([^;]+)/);
    if (match) sessionToken = match[1];
  }
  
  return { 
    status: response.status, 
    data: text ? JSON.parse(text) : null,
    sessionToken
  };
}

async function step(num: number, description: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`✅ Step ${num}: ${description}`);
  } catch (error: any) {
    console.error(`❌ Step ${num} FAILED: ${description}`);
    console.error(`   Error: ${error.message}`);
    throw error;
  }
}

async function main() {
  console.log('🎵 Perfect Pitch API - Test User Scenario\n');

  // Step 1: Songwriter registers
  await step(1, 'Songwriter registers an account', async () => {
    const res = await request('POST', '/api/auth/sign-up/email', {
      email: songwriter.email,
      password: songwriter.password,
      name: songwriter.name,
    });
    if (res.status !== 200) throw new Error(`Registration failed: ${JSON.stringify(res.data)}`);
    songwriter.token = res.sessionToken;
    songwriter.id = res.data.user.id;
  });

  // Step 2: Manager logs in
  await step(2, 'Manager logs in', async () => {
    const res = await request('POST', '/api/auth/sign-in/email', {
      email: manager.email,
      password: manager.password,
    });
    if (res.status !== 200) throw new Error(`Login failed: ${JSON.stringify(res.data)}`);
    manager.token = res.sessionToken;
    manager.id = res.data.user.id;

    // Get manager's organization
    const orgsRes = await request('GET', '/api/users/organizations', undefined, manager.token);
    if (!orgsRes.data.organizations || orgsRes.data.organizations.length === 0) {
      throw new Error('Manager has no organizations');
    }
    orgId = orgsRes.data.organizations[0].organizationId;
  });

  // Step 3: Manager invites songwriter and artist
  await step(3, 'Manager invites songwriter and artist', async () => {
    // Invite songwriter
    const songwriterRes = await request('POST', `/api/organizations/${orgId}/invitations`, {
      email: songwriter.email,
      role: 'songwriter',
    }, manager.token);
    if (songwriterRes.status !== 200) throw new Error(`Invite songwriter failed: ${JSON.stringify(songwriterRes.data)}`);

    // Invite artist
    const artistRes = await request('POST', `/api/organizations/${orgId}/invitations`, {
      email: artist.email,
      role: 'artist',
      profession: 'Vocalist',
    }, manager.token);
    if (artistRes.status !== 200) throw new Error(`Invite artist failed: ${JSON.stringify(artistRes.data)}`);
  });

  // Step 4: Songwriter logs in and accepts invitation
  await step(4, 'Songwriter accepts invitation', async () => {
    const invitesRes = await request('GET', '/api/users/invitations', undefined, songwriter.token);
    if (!invitesRes.data.invitations || invitesRes.data.invitations.length === 0) {
      throw new Error('Songwriter has no invitations');
    }
    const invitationId = invitesRes.data.invitations[0].id;

    const acceptRes = await request('POST', `/api/users/invitations/${invitationId}/respond`, {
      accept: true,
    }, songwriter.token);
    if (acceptRes.status !== 200) throw new Error(`Accept invitation failed: ${JSON.stringify(acceptRes.data)}`);
  });

  // Step 5: Artist registers and accepts invitation
  await step(5, 'Artist registers and accepts invitation', async () => {
    const registerRes = await request('POST', '/api/auth/sign-up/email', {
      email: artist.email,
      password: artist.password,
      name: artist.name,
    });
    if (registerRes.status !== 200) throw new Error(`Artist registration failed: ${JSON.stringify(registerRes.data)}`);
    artist.token = registerRes.sessionToken;
    artist.id = registerRes.data.user.id;

    const invitesRes = await request('GET', '/api/users/invitations', undefined, artist.token);
    if (!invitesRes.data.invitations || invitesRes.data.invitations.length === 0) {
      throw new Error('Artist has no invitations');
    }
    const invitationId = invitesRes.data.invitations[0].id;

    const acceptRes = await request('POST', `/api/users/invitations/${invitationId}/respond`, {
      accept: true,
    }, artist.token);
    if (acceptRes.status !== 200) throw new Error(`Accept invitation failed: ${JSON.stringify(acceptRes.data)}`);
  });

  // Step 6: Songwriter creates a new song
  await step(6, 'Songwriter creates a new song', async () => {
    const res = await request('POST', '/api/users/songs', {
      title: 'Bohemian Rhapsody',
      url: 'https://cdn.example.com/bohemian-rhapsody.mp3',
    }, songwriter.token);
    if (res.status !== 200) throw new Error(`Create song failed: ${JSON.stringify(res.data)}`);
    songId = res.data.id;
  });

  // Step 7: Manager views lists
  await step(7, 'Manager views lists of songs, songwriters, and artists', async () => {
    const songsRes = await request('GET', `/api/organizations/${orgId}/songs`, undefined, manager.token);
    if (songsRes.status !== 200) throw new Error(`List songs failed: ${JSON.stringify(songsRes.data)}`);

    const songwritersRes = await request('GET', `/api/organizations/${orgId}/songwriters`, undefined, manager.token);
    if (songwritersRes.status !== 200) throw new Error(`List songwriters failed: ${JSON.stringify(songwritersRes.data)}`);

    const artistsRes = await request('GET', `/api/organizations/${orgId}/artists`, undefined, manager.token);
    if (artistsRes.status !== 200) throw new Error(`List artists failed: ${JSON.stringify(artistsRes.data)}`);
  });

  // Step 8: Manager creates a pitch
  await step(8, 'Manager creates a pitch and assigns artist', async () => {
    const res = await request('POST', `/api/organizations/${orgId}/pitches`, {
      songId,
      tags: 'rock, opera, epic',
      description: 'Perfect for a dramatic performance',
      targetArtistIds: [artist.id],
    }, manager.token);
    if (res.status !== 200) throw new Error(`Create pitch failed: ${JSON.stringify(res.data)}`);
    pitchId = res.data.pitchId;
  });

  // Step 9: Manager sees pitch in organization list
  await step(9, 'Pitch is visible to Manager in organization pitch list', async () => {
    const res = await request('GET', `/api/organizations/${orgId}/pitches`, undefined, manager.token);
    if (res.status !== 200) throw new Error(`List pitches failed: ${JSON.stringify(res.data)}`);
    const pitch = res.data.pitches.find((p: any) => p.id === pitchId);
    if (!pitch) throw new Error('Pitch not found in manager list');
  });

  // Step 10: Songwriter sees pitch (as song author)
  await step(10, 'Pitch is visible to Songwriter (as song author)', async () => {
    const res = await request('GET', '/api/users/pitches', undefined, songwriter.token);
    if (res.status !== 200) throw new Error(`List pitches failed: ${JSON.stringify(res.data)}`);
    const pitch = res.data.pitches.find((p: any) => p.id === pitchId);
    if (!pitch) throw new Error('Pitch not found in songwriter list');
  });

  // Step 11: Artist sees pitch (as target artist)
  await step(11, 'Pitch is visible to Artist (as target artist)', async () => {
    const res = await request('GET', '/api/users/pitches', undefined, artist.token);
    if (res.status !== 200) throw new Error(`List pitches failed: ${JSON.stringify(res.data)}`);
    const pitch = res.data.pitches.find((p: any) => p.id === pitchId);
    if (!pitch) throw new Error('Pitch not found in artist list');
  });

  console.log('\n🎉 All test steps passed successfully!');
}

main().catch((error) => {
  console.error('\n💥 Test scenario failed:', error.message);
  process.exit(1);
});
