import { useEffect, useRef } from 'react';

export function useGameSocket(gameId, token, onMessage) {
  const wsRef = useRef(null);

  useEffect(() => {
    if (!gameId || !token) return;
    const ws = new WebSocket(`ws://localhost:3001?gameId=${gameId}&token=${token}`);
    wsRef.current = ws;
    ws.onmessage = (e) => {
      try { onMessage(JSON.parse(e.data)); } catch {}
    };
    ws.onerror = () => {};
    return () => ws.close();
  }, [gameId, token]);

  return wsRef;
}
