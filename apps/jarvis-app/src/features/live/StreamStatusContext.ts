import { createContext, useContext } from "react";
import type { StreamStatus } from "./stream";

export const StreamStatusContext = createContext<StreamStatus>("idle");
export const useStreamStatus = (): StreamStatus => useContext(StreamStatusContext);
