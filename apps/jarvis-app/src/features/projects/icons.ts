import {
  BookOpen, Bot, Brain, Briefcase, Camera, Code, Cpu, Database, FlaskConical, FolderClosed, Gamepad2, Globe,
  Heart, House, Leaf, Music, Palette, Rocket, ShoppingBag, Smartphone, Sparkles, Star, Terminal, Wrench,
  type LucideIcon,
} from "lucide-react";

/** Icons a project can wear (Projects > ... > Change icon). Keys are what the daemon stores. */
export const projectIcons: Record<string, LucideIcon> = {
  folder: FolderClosed, code: Code, terminal: Terminal, rocket: Rocket, globe: Globe, smartphone: Smartphone,
  bot: Bot, brain: Brain, cpu: Cpu, database: Database, flask: FlaskConical, wrench: Wrench,
  book: BookOpen, briefcase: Briefcase, palette: Palette, camera: Camera, music: Music, gamepad: Gamepad2,
  shop: ShoppingBag, home: House, leaf: Leaf, heart: Heart, star: Star, sparkles: Sparkles,
};

export const projectIcon = (key: string | undefined): LucideIcon => (key && projectIcons[key]) || FolderClosed;
