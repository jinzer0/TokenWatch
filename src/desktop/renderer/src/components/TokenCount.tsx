import type { ReactElement, ReactNode } from 'react';
import { createContext, useContext, useState } from 'react';

import { formatCount } from '../utils/formatters.js';

type TokenFormat = 'exact' | 'compact';

type TokenDisplayPreference = {
  readonly format: TokenFormat;
  readonly saveFailed: boolean;
  readonly setFormat: (format: TokenFormat) => void;
};

const storageKey = 'tokenwatch.appearance.token-format';
const TokenDisplayContext = createContext<TokenDisplayPreference | null>(null);
const compactFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1
});

const readTokenFormat = (): TokenFormat => {
  try {
    return window.localStorage.getItem(storageKey) === 'compact' ? 'compact' : 'exact';
  } catch {
    return 'exact';
  }
};

export const useTokenDisplayPreference = (): TokenDisplayPreference | null =>
  useContext(TokenDisplayContext);

export const TokenDisplayProvider = ({
  children
}: {
  readonly children: ReactNode;
}): ReactElement => {
  const [format, setFormat] = useState<TokenFormat>(readTokenFormat);
  const [saveFailed, setSaveFailed] = useState(false);

  const changeFormat = (nextFormat: TokenFormat): void => {
    setFormat(nextFormat);
    try {
      window.localStorage.setItem(storageKey, nextFormat);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };

  return (
    <TokenDisplayContext.Provider value={{ format, saveFailed, setFormat: changeFormat }}>
      {children}
    </TokenDisplayContext.Provider>
  );
};

export const TokenCount = ({ value }: { readonly value: number }): ReactNode => {
  const exact = formatCount(value);
  const preference = useTokenDisplayPreference();
  return preference?.format === 'compact' && value >= 1000 ? (
    <abbr className="token-count" title={exact}>
      {compactFormat.format(value).replace(/K$/, 'k')}
    </abbr>
  ) : (
    exact
  );
};
