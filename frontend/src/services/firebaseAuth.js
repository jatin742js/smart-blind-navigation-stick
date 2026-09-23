import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { auth } from '../firebase/firebaseConfig.js';
import { request } from './api.js';

function firebaseError(error) {
  const messages = {
    'auth/email-already-in-use': 'This email is already registered. Please sign in instead.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password is too weak. Use at least 10 characters with letters and numbers.',
    'auth/operation-not-allowed': 'Email/password sign-up is disabled in Firebase Console.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Firebase API key is invalid. Check frontend/.env.',
    'auth/network-request-failed': 'Could not reach Firebase. Check your internet connection.'
  };
  return new Error(messages[error.code] || error.message || 'Firebase Authentication failed.');
}

async function exchangeFirebaseToken(user, profile = {}) {
  const idToken = await user.getIdToken(true);
  const backendResult = await request('/auth/firebase', { method: 'POST', body: { idToken, name: profile.name || user.displayName || '', phone: profile.phone || user.phoneNumber || '' } });
  localStorage.setItem('authToken', idToken);
  console.debug('Firebase user authenticated:', Boolean(user?.uid));
  console.debug('authToken exists:', Boolean(localStorage.getItem('authToken')));
  return { ...backendResult, token: idToken };
}

export async function registerWithFirebase({ name, phone, email, password }) {
  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    return exchangeFirebaseToken(result.user, { name, phone });
  } catch (error) {
    throw firebaseError(error);
  }
}

export async function loginUser(email, password) {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    const token = await user.getIdToken(true);
    console.debug('Fresh Firebase token generated:', Boolean(token));
    const backendResult = await request('/auth/firebase', { method: 'POST', body: { idToken: token } });
    localStorage.setItem('authToken', token);
    console.debug('Firebase user authenticated:', Boolean(user?.uid));
    console.debug('authToken exists:', Boolean(localStorage.getItem('authToken')));
    return { ...backendResult, token };
  } catch (error) {
    throw firebaseError(error);
  }
}

export const loginWithFirebase = loginUser;

export async function resetFirebasePassword(email) {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    throw firebaseError(error);
  }
}

export async function logoutFirebase() {
  if (auth.currentUser) await signOut(auth);
}
