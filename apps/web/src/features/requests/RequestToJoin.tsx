import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { inputClass, primaryButton, secondaryButton } from '../../lib/ui';
import { requestsApi } from './requests-api';
import { StatusBadge } from './StatusBadge';

export function RequestToJoin({ tripId }: { tripId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');

  const mine = useQuery({ queryKey: ['requests', 'mine'], queryFn: requestsApi.mine });
  const send = useMutation({
    mutationFn: () => requestsApi.create(tripId, message),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  });

  // A withdrawn request can be re-sent, so only live requests block the button.
  const existing = mine.data?.requests.find((r) => r.tripId === tripId && r.status !== 'CANCELLED');
  if (existing) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <StatusBadge status={existing.status} />
        <Link
          to={existing.status === 'ACCEPTED' ? `/trips/${tripId}/chat` : '/requests'}
          className="underline"
        >
          {existing.status === 'ACCEPTED' ? 'Open chat' : 'View request'}
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <button className={secondaryButton} onClick={() => setOpen(true)}>
        Ask to join
      </button>
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    send.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-2">
      <textarea
        rows={2}
        maxLength={500}
        placeholder="Say hello (optional)"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        className={inputClass}
      />
      <ErrorAlert error={send.error} />
      <div className="flex gap-2">
        <button type="submit" disabled={send.isPending} className={primaryButton}>
          {send.isPending ? 'Sending…' : 'Send request'}
        </button>
        <button type="button" className={secondaryButton} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}