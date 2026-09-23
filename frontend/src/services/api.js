import { auth } from '../firebase/firebaseConfig.js';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function request(path, { token, method = 'GET', body } = {}) {
  const send = async (authToken) => fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  let authToken = localStorage.getItem('authToken') || token;
  let response = await send(authToken);
  if (response.status === 401 && auth.currentUser) {
    const firebaseToken = await auth.currentUser.getIdToken(true);
    localStorage.setItem('authToken', firebaseToken);
    authToken = firebaseToken;
    response = await send(authToken);
  }
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
