import type { FirebaseAuthVerifier } from '../../server/src/auth/firebaseAuth';

export const TEST_AUTH_TOKEN = 'test-valid-firebase-id-token-1234567890';
export const TEST_AUTH_HEADER = `Bearer ${TEST_AUTH_TOKEN}`;
export const TEST_USER_UID = 'test_uid_primary';

export function createTestAuthVerifier(
  uid: string = TEST_USER_UID
): FirebaseAuthVerifier {
  return {
    async verifyIdToken(token: string) {
      if (token === TEST_AUTH_TOKEN) {
        return {
          uid,
          email: `${uid}@example.test`,
          emailVerified: true,
        };
      }
      if (token.startsWith('test-user-')) {
        const suffix = token.slice('test-user-'.length).replace(/[^a-zA-Z0-9_-]/g, '_');
        return {
          uid: suffix || 'secondary_uid',
          email: `${suffix}@example.test`,
          emailVerified: true,
        };
      }
      const err = Object.assign(new Error('Invalid test token'), {
        code: 'auth/argument-error',
      });
      throw err;
    },
  };
}
