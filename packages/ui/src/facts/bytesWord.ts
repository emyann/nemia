/**
 * Bytes as a person reads them, as the CLI's `prune` prints a worktree's size (`sizeOf`).
 * @param bytes The size, in bytes.
 */
export const bytesWord = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KB`
      : bytes < 1024 ** 3
        ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
        : `${(bytes / 1024 ** 3).toFixed(2)} GB`;
