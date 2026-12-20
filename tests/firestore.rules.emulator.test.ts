import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

/**
 * Genuine Firebase Firestore Security Rules Emulator Test Suite.
 *
 * Prerequisites:
 *   - Java 11+ (JRE/JDK) installed locally
 *   - Firebase CLI (`firebase-tools`) installed
 *
 * Run with:
 *   firebase emulators:exec --only firestore "bun run test:rules"
 */
const PROJECT_ID = 'demo-andaaz-se-rules';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

function makeValidRecipe(ownerId: string, id = 'recipe_1') {
  return {
    id,
    ownerId,
    title: 'Dal Tadka',
    description: 'Home-style yellow dal with cumin tadka.',
    cuisine: 'North Indian',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 25,
    language: 'hinglish',
    originalTranscript: 'Ek katori dal, thoda sa namak.',
    correctedTranscript: 'Ek katori dal, thoda sa namak.',
    imageKey: 'dish_dal_tadka',
    ingredients: [
      {
        id: 'ing_1',
        name: 'Toor dal',
        unit: 'katori',
        provenance: 'estimated',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Wash and pressure cook dal until soft.',
        heatLevel: 'medium',
      },
    ],
    aiSuggestions: ['Serve hot with jeera rice.'],
    uncertainties: ['thoda sa namak'],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function makeValidImage(ownerId: string, recipeId = 'recipe_1', id = 'img_1') {
  return {
    id,
    recipeId,
    ownerId,
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    mimeType: 'image/png',
    width: 128,
    height: 128,
    byteSize: 68,
    provider: 'google-gemini-interactions',
    model: 'gemini-3.1-flash-lite-image',
    prompt: 'Studio overhead shot of dal tadka',
    altText: 'Dal Tadka',
    fingerprint: 'abc123fingerprint',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

describe('Firestore Security Rules (Emulator)', () => {
  beforeAll(async () => {
    const rules = fs.readFileSync(RULES_PATH, 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  it('denies unauthenticated read and write access to all collections', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, 'recipes', 'recipe_1')));
    await assertFails(setDoc(doc(anonDb, 'recipes', 'recipe_1'), makeValidRecipe('anon')));
    await assertFails(getDoc(doc(anonDb, 'recipeImages', 'img_1')));
    await assertFails(getDoc(doc(anonDb, 'users', 'alice', 'preferences', 'settings')));
  });

  it('blocks writes from signed-in users whose email is not verified', async () => {
    const unverifiedDb = testEnv
      .authenticatedContext('alice', { email: 'alice@example.com', email_verified: false })
      .firestore();

    await assertFails(setDoc(doc(unverifiedDb, 'recipes', 'recipe_1'), makeValidRecipe('alice')));
    await assertFails(
      setDoc(doc(unverifiedDb, 'users', 'alice', 'preferences', 'settings'), {
        ownerId: 'alice',
        preferredLanguage: 'hinglish',
        unitSystem: 'both',
        defaultServings: 4,
        katoriMl: 150,
        storeTranscriptHistory: true,
        reducedMotion: false,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('enforces cross-user read, update, and delete isolation for recipes and preferences', async () => {
    const aliceDb = testEnv
      .authenticatedContext('alice', { email: 'alice@example.com', email_verified: true })
      .firestore();
    const bobDb = testEnv
      .authenticatedContext('bob', { email: 'bob@example.com', email_verified: true })
      .firestore();

    await assertSucceeds(setDoc(doc(aliceDb, 'recipes', 'recipe_1'), makeValidRecipe('alice')));
    await assertSucceeds(getDoc(doc(aliceDb, 'recipes', 'recipe_1')));

    await assertFails(getDoc(doc(bobDb, 'recipes', 'recipe_1')));
    await assertFails(updateDoc(doc(bobDb, 'recipes', 'recipe_1'), { title: 'Hijacked' }));
    await assertFails(deleteDoc(doc(bobDb, 'recipes', 'recipe_1')));

    const alicePrefsRef = doc(aliceDb, 'users', 'alice', 'preferences', 'settings');
    await assertSucceeds(
      setDoc(alicePrefsRef, {
        ownerId: 'alice',
        preferredLanguage: 'hinglish',
        unitSystem: 'both',
        defaultServings: 4,
        katoriMl: 150,
        storeTranscriptHistory: true,
        reducedMotion: false,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDoc(alicePrefsRef));

    const bobRefToAlicePrefs = doc(bobDb, 'users', 'alice', 'preferences', 'settings');
    await assertFails(getDoc(bobRefToAlicePrefs));
    await assertFails(
      updateDoc(bobRefToAlicePrefs, {
        katoriMl: 200,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(bobRefToAlicePrefs));
  });

  it('enforces immutability of ownerId, createdAt, and originalTranscript on recipe update', async () => {
    const aliceDb = testEnv
      .authenticatedContext('alice', { email: 'alice@example.com', email_verified: true })
      .firestore();
    const ref = doc(aliceDb, 'recipes', 'recipe_1');
    await assertSucceeds(setDoc(ref, makeValidRecipe('alice')));

    await assertFails(
      updateDoc(ref, {
        ownerId: 'bob',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(ref, {
        originalTranscript: 'Tampered original transcript',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(ref, {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(ref, {
        title: 'Updated Dal Tadka',
        correctedTranscript: 'Updated transcript',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(ref, {
        originalTranscript: '',
        correctedTranscript: '',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('rejects malformed ingredient and step array elements at index 0', async () => {
    const aliceDb = testEnv
      .authenticatedContext('alice', { email: 'alice@example.com', email_verified: true })
      .firestore();

    const badIngredients = {
      ...makeValidRecipe('alice', 'bad_ing'),
      ingredients: [{ invalid: true }],
    };
    await assertFails(setDoc(doc(aliceDb, 'recipes', 'bad_ing'), badIngredients));

    const badSteps = {
      ...makeValidRecipe('alice', 'bad_step'),
      steps: [{ text: 'Missing stepNumber and heatLevel' }],
    };
    await assertFails(setDoc(doc(aliceDb, 'recipes', 'bad_step'), badSteps));
  });

  it('enforces recipeImages ownership, cross-document reference, and allows atomic batch create', async () => {
    const aliceDb = testEnv
      .authenticatedContext('alice', { email: 'alice@example.com', email_verified: true })
      .firestore();
    const bobDb = testEnv
      .authenticatedContext('bob', { email: 'bob@example.com', email_verified: true })
      .firestore();

    // Atomic batch creation of recipe + image for Alice succeeds via existsAfter/getAfter
    const batch = writeBatch(aliceDb);
    batch.set(doc(aliceDb, 'recipes', 'recipe_batch'), makeValidRecipe('alice', 'recipe_batch'));
    batch.set(
      doc(aliceDb, 'recipeImages', 'img_batch'),
      makeValidImage('alice', 'recipe_batch', 'img_batch')
    );
    await assertSucceeds(batch.commit());

    // Bob cannot read Alice's image or attach his image to Alice's recipe
    await assertFails(getDoc(doc(bobDb, 'recipeImages', 'img_batch')));
    await assertFails(
      setDoc(
        doc(bobDb, 'recipeImages', 'img_bob_hijack'),
        makeValidImage('bob', 'recipe_batch', 'img_bob_hijack')
      )
    );

    // Orphan image referencing a nonexistent recipe fails
    await assertFails(
      setDoc(
        doc(aliceDb, 'recipeImages', 'img_orphan'),
        makeValidImage('alice', 'nonexistent_recipe', 'img_orphan')
      )
    );

    // Unexpected extra fields on recipe document are rejected
    await assertFails(
      setDoc(doc(aliceDb, 'recipes', 'recipe_extra'), {
        ...makeValidRecipe('alice', 'recipe_extra'),
        unexpectedField: 'nope',
      })
    );

    // Non-raster SVG dataUrl on recipeImages is rejected
    await assertFails(
      setDoc(doc(aliceDb, 'recipeImages', 'img_svg'), {
        ...makeValidImage('alice', 'recipe_batch', 'img_svg'),
        mimeType: 'image/svg+xml',
        dataUrl: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjwvc3ZnPg==',
      })
    );
  });
});
