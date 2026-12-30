import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { ApiError } from '../../lib/api';
import { socket } from '../../lib/socket';
import { inputClass, primaryButton, secondaryButton } from '../../lib/ui';
import { useAuthStore } from '../../stores/auth-store';
import { useRealtimeStore } from '../../stores/realtime-store';
import { tripsApi } from '../trips/trips-api';
import { chatApi } from './chat-api';
import { addMessageToPages, type ChatPages } from './chat-cache';

function describeSendError(error: string, retryAfterMs?: number): string {
  switch (error) {
    case 'Trip not found':
      return "You're not part of this chat any more.";
    case 'rate_limited':
      return `You're sending messages too fast. Try again in ${Math.ceil((retryAfterMs ?? 1000) / 1000)}s.`;
    case 'invalid_payload':
      return 'That message could not be sent (it is empty or too long).';
    default:
      return 'Could not send the message. Please try again.';
  }
}

export function ChatPage() {
  const { id: tripId = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const connected = useRealtimeStore((s) => s.connected);

  const trip = useQuery({
    queryKey: ['trips', 'detail', tripId],
    queryFn: () => tripsApi.get(tripId),
    retry: false,
  });

  const history = useInfiniteQuery({
    queryKey: ['chat', tripId],
    queryFn: ({ pageParam }) => chatApi.history(tripId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    retry: false,
  });

  const [joinError, setJoinError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Rooms belong to a connection, so join again after every (re)connect, and live messages
  // go straight into the query cache.
  useEffect(() => {
    const join = () => {
      socket.emit('trip:join', { tripId }, (res) => {
        if (!res.ok) {
          setJoinError(res.error);
          return;
        }
        setJoinError(null);
        // Refetch after joining: closes the gap for messages sent before the join or while offline.
        void queryClient.invalidateQueries({ queryKey: ['chat', tripId] });
      });
    };

    const onMessage = (message: Parameters<typeof addMessageToPages>[1]) => {
      if (message.tripId !== tripId) return;
      queryClient.setQueryData<ChatPages>(['chat', tripId], (old) => addMessageToPages(old, message));
    };

    socket.on('connect', join);
    socket.on('message:new', onMessage);
    if (socket.connected) join();

    return () => {
      socket.off('connect', join);
      socket.off('message:new', onMessage);
      if (socket.connected) socket.emit('trip:leave', { tripId });
    };
  }, [tripId, queryClient]);

  // Pages are newest first; show oldest to newest.
  const messages = useMemo(
    () => (history.data?.pages ?? []).flatMap((page) => page.messages).reverse(),
    [history.data],
  );

  // Scroll down only when a NEWER message arrives, not when older history is loaded above.
  const newestId = messages[messages.length - 1]?.id;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [newestId]);

  function handleSend(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    if (!socket.connected) {
      setSendError('Not connected. Reconnecting…');
      return;
    }

    setSending(true);
    setSendError(null);
    // If the connection drops mid-send the acknowledgement never arrives, so don't wait forever.
    const timer = window.setTimeout(() => {
      setSending(false);
      setSendError('No response from the server. Please try again.');
    }, 8_000);

    socket.emit('message:send', { tripId, body }, (res) => {
      window.clearTimeout(timer);
      setSending(false);
      if (res.ok) {
        setDraft('');
      } else {
        setSendError(describeSendError(res.error, res.retryAfterMs));
      }
    });
  }

  const notAMember =
    joinError === 'Trip not found' || (history.error instanceof ApiError && history.error.status === 404);

  return (
    <main className="mx-auto mt-8 w-full max-w-2xl space-y-3 px-4 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Trip chat</h1>
          {trip.data && <p className="text-sm text-slate-600">{trip.data.trip.title}</p>}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className={connected ? 'text-green-700' : 'text-amber-700'}>
            {connected ? 'Live' : 'Reconnecting…'}
          </span>
          <Link to="/trips" className="underline">
            My trips
          </Link>
        </div>
      </div>

      {notAMember ? (
        <p role="alert" className="rounded bg-amber-50 p-3 text-sm text-amber-800">
          You're not a member of this chat. It is open to the trip owner and accepted companions.
        </p>
      ) : (
        <>
          <ErrorAlert error={history.error ?? (joinError ? 'Could not join the chat.' : null)} />

          <div className="h-[55vh] space-y-2 overflow-y-auto rounded border border-slate-200 p-3">
            {history.hasNextPage && (
              <div className="text-center">
                <button
                  className={secondaryButton}
                  disabled={history.isFetchingNextPage}
                  onClick={() => void history.fetchNextPage()}
                >
                  {history.isFetchingNextPage ? 'Loading…' : 'Load older messages'}
                </button>
              </div>
            )}

            {history.isPending && <p className="text-slate-500">Loading…</p>}
            {history.isSuccess && messages.length === 0 && (
              <p className="text-center text-sm text-slate-500">No messages yet. Say hello!</p>
            )}

            {messages.map((m) => {
              const mine = m.senderId === userId;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded px-3 py-2 text-sm ${
                      mine ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-900'
                    }`}
                  >
                    {!mine && <p className="mb-0.5 text-xs font-semibold">{m.senderName ?? 'Traveller'}</p>}
                    {/* Rendered as text, never as HTML. */}
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={`mt-0.5 text-[10px] ${mine ? 'text-slate-300' : 'text-slate-400'}`}>
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="space-y-2">
            <div className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                placeholder="Write a message"
                aria-label="Message"
                className={`${inputClass} mt-0`}
              />
              <button type="submit" disabled={sending || draft.trim() === ''} className={primaryButton}>
                Send
              </button>
            </div>
            <ErrorAlert error={sendError} />
          </form>
        </>
      )}
    </main>
  );
}