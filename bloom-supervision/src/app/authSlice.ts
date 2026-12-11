import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type User = { id: number; name: string; email: string; role: string; permissions: string[]; twoFactor: boolean };
type State = { token: string | null; user: User | null; ready: boolean };
// The access token lives only in memory; a httpOnly refresh cookie restores the session on reload.
const initialState: State = { token: null, user: null, ready: false };

const slice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    signedIn: (s, a: PayloadAction<{ accessToken: string; user: User }>) => { s.token = a.payload.accessToken; s.user = a.payload.user; s.ready = true; },
    tokenRefreshed: (s, a: PayloadAction<{ accessToken: string; user: User }>) => { s.token = a.payload.accessToken; s.user = a.payload.user; },
    userUpdated: (s, a: PayloadAction<Partial<User>>) => { if (s.user) Object.assign(s.user, a.payload); },
    signedOut: s => { s.token = null; s.user = null; s.ready = true; },
  },
});
export const { signedIn, tokenRefreshed, userUpdated, signedOut } = slice.actions;
export default slice.reducer;

/* "manage" implies "view"; "*" grants everything (mirrors the API). */
export const can = (user: User | null, perm?: string) => {
  if (!perm) return true;
  if (!user) return false;
  const p = user.permissions;
  return p.includes("*") || p.includes(perm) || (perm.endsWith(":view") && p.includes(perm.replace(":view", ":manage")));
};
