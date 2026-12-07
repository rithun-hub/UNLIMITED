export const BRAND = {
  name: 'UNLIMITED',
  tagline: 'Share Without Limits.',
  colors: {
    deepBlack: '#08090D',
    charcoal: '#111318',
    darkSurface: '#181B22',
    purpleAccent: '#873BFF',
    electricBlue: '#315BFF',
    cyanAccent: '#25C8F5',
    white: '#FFFFFF',
    secondaryText: '#A7AAB4',
  },
} as const;

export const TRANSFER_CONSTANTS = {
  DEFAULT_CHUNK_SIZE: 256 * 1024, // 256 KB
  LARGE_FILE_CHUNK_SIZE: 1024 * 1024, // 1 MB for > 100 MB files
  MAX_BUFFERED_AMOUNT: 8 * 1024 * 1024, // 8 MB WebRTC backpressure threshold
  LOW_WATER_MARK: 2 * 1024 * 1024, // 2 MB resume threshold
  PROGRESS_EMIT_INTERVAL_MS: 250,
} as const;

export const QR_TYPES = {
  NEARBY_PAIR: 'nearby_pair',
  GLOBAL_TRANSFER: 'global_transfer',
  ROOM_INVITE: 'room_invite',
  USER_PROFILE: 'user_profile',
} as const;

export type QrInviteType = (typeof QR_TYPES)[keyof typeof QR_TYPES];
