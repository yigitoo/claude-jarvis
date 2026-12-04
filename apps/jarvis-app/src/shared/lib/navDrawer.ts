import { createStore } from "./createStore";

/** Open state of the phone navigation drawer (history, projects, settings). */
export const navDrawer = createStore(false);
export const openNavDrawer = (): void => navDrawer.set(true);
export const closeNavDrawer = (): void => navDrawer.set(false);
