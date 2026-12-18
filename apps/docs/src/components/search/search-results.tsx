'use client';

import type { RefObject } from 'react';

import { ScrollArea } from '@/components/scroll-area/scroll-area';

import styles from './search.module.css';
import { resultOptionId } from './use-highlight';
import type { SearchResult, useSearchBackend } from './use-search-backend';

type BackendStates = Pick<ReturnType<typeof useSearchBackend>, 'backendState' | 'queryState'>;

const FADE_THRESHOLD_PX = { yStart: 8, yEnd: 1 };

interface StatusMessage {
  text: string;
  shows: (states: BackendStates, resultCount: number) => boolean;
}

const STATUS_MESSAGES: StatusMessage[] = [
  {
    text: 'Loading results…',
    shows: ({ backendState, queryState }) => backendState === 'loading' || queryState === 'loading',
  },
  {
    text: 'Search index unavailable. Build the docs to generate the Pagefind index.',
    shows: ({ backendState, queryState }) =>
      backendState === 'unavailable' || queryState === 'unavailable',
  },
  {
    text: 'No results found.',
    shows: ({ backendState, queryState }, resultCount) =>
      backendState === 'ready' && queryState === 'ready' && resultCount === 0,
  },
];

interface SearchStatusProps extends BackendStates {
  hasQuery: boolean;
  resultCount: number;
}

export function SearchStatus({
  backendState,
  queryState,
  hasQuery,
  resultCount,
}: SearchStatusProps) {
  const states = { backendState, queryState };

  return (
    <div role="status">
      {hasQuery &&
        STATUS_MESSAGES.filter((message) => message.shows(states, resultCount)).map((message) => (
          <p className={styles.message} key={message.text}>
            {message.text}
          </p>
        ))}
    </div>
  );
}

interface SearchResultsProps {
  results: SearchResult[];
  selectedIndex: number;
  listRef: RefObject<HTMLUListElement | null>;
  onChoose: (url: string) => void;
  onHover: (index: number) => void;
}

export function SearchResults({
  results,
  selectedIndex,
  listRef,
  onChoose,
  onHover,
}: SearchResultsProps) {
  return (
    <ScrollArea
      className={styles.resultsScroller}
      edgeFades="both"
      overflowEdgeThreshold={FADE_THRESHOLD_PX}
      viewportClassName={styles.resultsViewport}
    >
      <ul className={styles.results} id="search-results" ref={listRef} role="listbox">
        {results.map((result, resultIndex) => (
          <li
            aria-selected={resultIndex === selectedIndex}
            className={styles.row}
            id={resultOptionId(resultIndex)}
            key={result.url}
            onClick={() => onChoose(result.url)}
            onMouseEnter={() => onHover(resultIndex)}
            role="option"
          >
            <div className={styles.title}>{result.title}</div>
            <div className={styles.excerpt} dangerouslySetInnerHTML={{ __html: result.excerpt }} />
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}
