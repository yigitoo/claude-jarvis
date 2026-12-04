import { createContext, useContext, type ReactNode } from "react";

/**
 * What the app shows at the trailing edge of every top-level header (the approvals count).
 * Provided once by the shell, so feature screens don't import each other's widgets.
 */
const Accessory = createContext<ReactNode>(null);
export const HeaderAccessoryProvider = Accessory.Provider;
export const useHeaderAccessory = (): ReactNode => useContext(Accessory);
