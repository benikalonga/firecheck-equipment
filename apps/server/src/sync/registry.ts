import { fireCommands } from '../domain/firesafety';
import type { CommandRegistry } from './engine';

export const registry: CommandRegistry = {
  ...fireCommands,
};
