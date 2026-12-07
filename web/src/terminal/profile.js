import { profile } from "../profile.js";

export { profile };

export const banner = String.raw` ___ ____ _____ ____
|_ _/ ___|_   _/ ___|
 | | |     | | \___ \
 | | |___  | |  ___) |
|___\____| |_| |____/
`.trimEnd();

export const welcomeCommands = [
  `kubectl describe pod ${profile.username}`,
  "cat interests.json",
];
