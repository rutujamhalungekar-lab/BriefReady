/**
 * Verification specification for Firestore Security Rules (Per-user isolation Dirty Dozen payloads).
 * Designed for use with @firebase/rules-unit-testing against Firestore Emulator.
 */
export const DIRTY_DOZEN_CASES = [
  { id: '1-unauth-project-read', path: 'projects/proj-1', auth: null, op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '2-unauth-user-read', path: 'users/user-a', auth: null, op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '3-cross-user-project-get', path: 'projects/proj-a', auth: 'user-b', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '4-cross-user-user-get', path: 'users/user-a', auth: 'user-b', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: '5-unfiltered-project-list', path: 'projects', auth: 'user-b', op: 'list-unfiltered', expected: 'PERMISSION_DENIED' },
  { id: '6-users-collection-list', path: 'users', auth: 'user-a', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: '7-forged-project-owner-create', path: 'projects/proj-b', auth: 'user-b', op: 'create', data: { userId: 'user-a' }, expected: 'PERMISSION_DENIED' },
  { id: '8-reassign-project-owner-update', path: 'projects/proj-a', auth: 'user-a', op: 'update', data: { userId: 'user-b' }, expected: 'PERMISSION_DENIED' },
  { id: '9-shadow-field-user-update', path: 'users/user-a', auth: 'user-a', op: 'update', data: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { id: '10-forged-timestamp-create', path: 'projects/proj-a', auth: 'user-a', op: 'create', data: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: '11-cross-user-project-delete', path: 'projects/proj-a', auth: 'user-b', op: 'delete', expected: 'PERMISSION_DENIED' },
  { id: '12-unknown-collection-access', path: 'systemConfig/global', auth: 'user-a', op: 'get', expected: 'PERMISSION_DENIED' },
];
