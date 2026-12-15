import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchWall, pageSize, watchWall, type Wall, type WallEntry } from './guestbook';

/** How often an open page asks for news: without a live connection, and as a safety net beside it. */
const REFRESH_MS = 30_000;
const REFRESH_LIVE_MS = 120_000;
/** Many pages hear of a new message in the same instant: they ask for the list spread over this time. */
const SPREAD_MS = 700;

export interface WallState {
  status: 'loading' | 'ready' | 'error';
  wall: Wall;
}

const EMPTY: Wall = { entries: [], first: [], hasMore: false };

/** Puts a message that was just sent on top, until the database answers with its place. */
const withOwn = (wall: Wall, entry: WallEntry): Wall =>
  wall.entries.some(({ id }) => id === entry.id) ? wall : { ...wall, entries: [entry, ...wall.entries] };

/**
 * The guestbook as the visitor sees it.
 * `near`: the section is coming up, so load it. `visible`: it is on the screen, so keep it up to date.
 */
export function useWall(near: boolean, visible: boolean) {
  const [state, setState] = useState<WallState>({ status: 'loading', wall: EMPTY });
  const [live, setLive] = useState(false);
  const count = useRef(pageSize);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++latest.current;
    const wall = await fetchWall(count.current);
    if (id !== latest.current) return; // a newer question is on its way
    setState((old) =>
      wall ? { status: 'ready', wall } : { ...old, status: old.wall.entries.length ? 'ready' : 'error' },
    );
  }, []);

  useEffect(() => {
    if (near) void refresh();
  }, [near, refresh]);

  // Listens only while the section is on the screen and the tab is in front, then catches up on return.
  useEffect(() => {
    if (!visible) return;
    let timer = 0;
    let stop = () => {};
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refresh(), Math.random() * SPREAD_MS);
    };
    const start = () => {
      stop();
      if (document.hidden) return;
      const hangUp = watchWall(soon, (connected) => {
        setLive(connected);
        if (connected) soon(); // whatever arrived while the line was being set up
      });
      stop = () => {
        window.clearTimeout(timer);
        setLive(false);
        hangUp();
        stop = () => {};
      };
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      document.removeEventListener('visibilitychange', start);
      stop();
    };
  }, [visible, refresh]);

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => !document.hidden && void refresh(), live ? REFRESH_LIVE_MS : REFRESH_MS);
    return () => window.clearInterval(id);
  }, [visible, live, refresh]);

  const showMore = useCallback(async () => {
    count.current += pageSize;
    await refresh();
  }, [refresh]);

  const add = useCallback(
    (entry: WallEntry) => {
      setState((old) => ({ status: 'ready', wall: withOwn(old.wall, entry) }));
      void refresh();
    },
    [refresh],
  );

  return { ...state, refresh, showMore, add };
}
