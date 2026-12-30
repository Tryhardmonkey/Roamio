import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { refreshAccessToken } from '../../lib/api';
import { socket } from '../../lib/socket';
import { useAuthStore } from '../../stores/auth-store';
import { useRealtimeStore } from '../../stores/realtime-store';

export function RealtimeBridge() {
  const queryClient = useQueryClient();
  const setConnected = useRealtimeStore((s) => s.setConnected);

  useEffect(() => {
    let triedRefresh = false;

    async function reconnectWithFreshToken() {
      const token = await refreshAccessToken();
      if (token) {
        socket.connect(); // the `auth` callback reads the new token from the store
      } else {
        useAuthStore.getState().clear(); // the refresh failed too: the session is over
      }
    }

    const onConnect = () => {
      triedRefresh = false;
      setConnected(true);
    };

    const onDisconnect = (reason: string) => {
      setConnected(false);
      // The server ends sockets whose token expired, and Socket.IO won't reconnect those by itself.
      if (reason === 'io server disconnect') void reconnectWithFreshToken();
    };

    const onConnectError = (err: Error) => {
      setConnected(false);
      if (err.message === 'unauthorized' && !triedRefresh) {
        triedRefresh = true; // one attempt only, so a bad token can't cause a loop
        void reconnectWithFreshToken();
      }
    };

    // The push only says "something changed": the server stays the source of truth.
    const onSignal = () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('notification:new', onSignal);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('notification:new', onSignal);
      socket.disconnect();
      setConnected(false);
    };
  }, [queryClient, setConnected]);

  return null;
}