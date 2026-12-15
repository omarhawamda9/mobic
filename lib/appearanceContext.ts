"use client";

import { createContext, useContext } from "react";
import { DEFAULT_APPEARANCE, type Appearance } from "./appearance";

/** Lets deep components (read-aloud, timers) see the student's settings without prop drilling. */
export const AppearanceContext = createContext<Appearance>(DEFAULT_APPEARANCE);
export const useAppearance = () => useContext(AppearanceContext);
