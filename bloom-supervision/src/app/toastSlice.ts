import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
export type Toast = { id: number; tone: "success" | "error" | "info"; title: string; body?: string };
let n = 0;
const slice = createSlice({
  name: "toasts",
  initialState: [] as Toast[],
  reducers: {
    pushToast: { reducer: (s, a: PayloadAction<Toast>) => { s.push(a.payload); if (s.length > 4) s.shift(); }, prepare: (t: Omit<Toast, "id">) => ({ payload: { ...t, id: ++n } }) },
    dropToast: (s, a: PayloadAction<number>) => s.filter(t => t.id !== a.payload),
  },
});
export const { pushToast, dropToast } = slice.actions;
export default slice.reducer;
