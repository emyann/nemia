/**
 * The machine's wall as the api answers it (`GET /api/wall`), typed by `objects`, for the stories that draw its word: walled, missing
 * with its commands, and each with a person's word that sessions may run bare.
 */
import type { BareAllowed, Wall } from 'objects';

/** A person's word that sessions may run bare, given in a year a story is never drawn in, so its instant reads the same any day. */
const WORD: BareAllowed = { at: '2025-11-16T14:05:00.000Z', by: 'lee', why: 'no root on this machine' };

/** A machine that walls its sessions. */
export const WALLED: Wall = { state: 'walls', message: 'every session runs inside the wall', fixes: [], bare: null };

/** A machine with no bubblewrap: a command for each system it may be. */
export const MISSING: Wall = {
  state: 'missing',
  message: 'bubblewrap (bwrap) is not installed',
  fixes: [
    { message: 'install bubblewrap on Debian or Ubuntu', command: 'sudo apt-get install bubblewrap' },
    { message: 'install bubblewrap on Fedora', command: 'sudo dnf install bubblewrap' },
    { message: 'install bubblewrap on Arch', command: 'sudo pacman -S bubblewrap' },
  ],
  bare: null,
};

/** A machine whose bubblewrap may make no user namespace: a command of several lines, then one of a line. */
export const RESTRICTED: Wall = {
  state: 'missing',
  message: 'bubblewrap cannot make a user namespace here',
  fixes: [
    {
      message: 'let bubblewrap alone make user namespaces',
      command: [
        "sudo tee /etc/apparmor.d/bwrap <<'EOF' && sudo apparmor_parser -r /etc/apparmor.d/bwrap",
        'profile bwrap /usr/bin/bwrap flags=(unconfined) {',
        '  userns,',
        '}',
        'EOF',
      ].join('\n'),
    },
    { message: 'let every program make them instead', command: 'sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0' },
  ],
  bare: null,
};

/** The same machine as `MISSING`, its sessions running with no wall on a person's word. */
export const BARE: Wall = { ...MISSING, bare: WORD };

/** A machine that walls its sessions, a person's word still standing from before it could. */
export const WALLED_WITH_A_WORD: Wall = { ...WALLED, bare: WORD };
