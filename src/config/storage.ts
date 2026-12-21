/** localStorage keys. Bump the version suffix when a stored shape changes. */

export const STORAGE_KEYS = {
  garage: 'bnr.garage.v1',
  best: 'bnr.best.v3',
  legacyBest: 'bnr.best.v2',
  ghosts: 'bnr.ghosts.v1',
  wallet: 'bnr.wallet.v1',
  upgrades: 'bnr.upgrades.v1',
  settings: 'bnr.settings.v2',
} as const;
