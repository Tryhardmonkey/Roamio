import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { timeAgo } from '../../lib/time';
import { notificationsApi, type AppNotification } from './notifications-api';

function destinationFor(n: AppNotification): string {
  switch (n.type) {
    case 'REQUEST_CREATED':
    case 'REQUEST_CANCELLED':
      return n.tripId ? `/trips/${n.tripId}/requests` : '/trips';
    case 'REQUEST_ACCEPTED':
      return n.tripId ? `/trips/${n.tripId}/chat` : '/requests';
    case 'REQUEST_DECLINED':
      return '/requests';
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // The socket triggers refetches; the interval is only a safety net if the socket is down.
  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
    refetchInterval: 60_000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });
  const markRead = useMutation({ mutationFn: notificationsApi.markRead, onSuccess: refresh });
  const markAll = useMutation({ mutationFn: notificationsApi.markAllRead, onSuccess: refresh });

  const unread = query.data?.unreadCount ?? 0;
  const items = query.data?.notifications ?? [];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications, ${unread} unread`}
        className="relative rounded px-1 text-lg"
      >
        <span aria-hidden>🔔</span>
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-semibold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            aria-label="Close notifications"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-20 mt-2 w-80 rounded border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
              <span className="text-sm font-semibold text-slate-900">Notifications</span>
              <button
                className="text-xs underline disabled:opacity-50"
                disabled={unread === 0 || markAll.isPending}
                onClick={() => markAll.mutate()}
              >
                Mark all read
              </button>
            </div>

            <ul className="max-h-96 overflow-y-auto">
              {items.length === 0 && <li className="px-3 py-4 text-sm text-slate-500">Nothing yet.</li>}
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    className="block w-full px-3 py-2 text-left hover:bg-slate-50"
                    onClick={() => {
                      if (!n.readAt) markRead.mutate(n.id);
                      setOpen(false);
                      navigate(destinationFor(n));
                    }}
                  >
                    <p className={`text-sm ${n.readAt ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>
                      {n.title}
                    </p>
                    <p className="text-xs text-slate-600">{n.body}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{timeAgo(n.createdAt)}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}