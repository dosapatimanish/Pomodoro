import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

/** Short-lived UI state shared by the main window and the mini timer. Never saved. */
const slice = createSlice({
  name: 'ui',
  initialState: { asking: false },
  reducers: {
    setAsking: (s, a: PayloadAction<boolean>) => {
      s.asking = a.payload
    },
  },
})
export const uiActions = slice.actions
export default slice.reducer
