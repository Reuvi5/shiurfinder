// /become-publisher: ask to add a shul, or yourself as a maggid shiur (FR-17).
//
// A shul's address is picked from Google's suggestions (the map's
// LocationSearch), so it gets a pin. The request waits for a moderator
// (FR-23), who checks it using the contact given; the answer comes by email.
// Meanwhile they're its admin already, so they can invite their team and post.

import { type FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { PublisherRequest, PublisherType } from '@shiurfinder/shared';
import { messageFor } from '../../core/api';
import { HAS_MAPS_KEY } from '../../core/config';
import { useSignInFirst } from '../../core/useSignInFirst';
import { AuthShell, BUTTON, ErrorBox, Field, FIELD, LINK } from '../account/AuthShell';
import { LocationSearch } from '../map/LocationSearch';
import { DEFAULT_LOCATION } from '../map/useSearchLocation';
import { sendPublisherRequest } from './publisher-requests.api';

export function BecomePublisherPage() {
  const { user } = useSignInFirst();
  const queryClient = useQueryClient();
  const [type, setType] = useState<PublisherType>('SHUL');
  const [name, setName] = useState('');
  const [place, setPlace] = useState<{ address: string; lat: number; lng: number } | null>(null);
  const [bio, setBio] = useState('');
  const [contact, setContact] = useState('');
  const [tried, setTried] = useState(false);

  const send = useMutation({
    mutationFn: sendPublisherRequest,
    // /account and the portal list it now.
    onSuccess: () => queryClient.invalidateQueries(),
  });

  if (!user) {
    return (
      <AuthShell title="Add a shul or maggid shiur">
        <p className="text-slate-500">Loading…</p>
      </AuthShell>
    );
  }

  if (send.data) {
    return (
      <AuthShell title="Request sent">
        <p className="text-sm">
          A moderator will check it and email you at {user.email}. Until then, nothing you post for{' '}
          {name.trim()} shows on the map, but you can already set it up.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          {type === 'SHUL' && (
            <Link to="/portal" className={LINK}>
              Post a shiur
            </Link>
          )}
          <Link
            to="/team/$publisherId"
            params={{ publisherId: send.data.publisherId }}
            className={LINK}
          >
            Invite your team
          </Link>
          <Link to="/account" className={LINK}>
            My account
          </Link>
        </div>
      </AuthShell>
    );
  }

  const missingPlace = type === 'SHUL' && !place;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (missingPlace) return;
    const request: PublisherRequest =
      type === 'SHUL'
        ? { type, name, contact, ...place! }
        : { type, name, contact, bio: bio || undefined };
    send.mutate(request);
  }

  return (
    <AuthShell title="Add a shul or maggid shiur">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        A moderator checks every request before it shows on ShiurFinder. You'll get an email when
        it's approved.
      </p>

      <form onSubmit={onSubmit} className="space-y-4">
        <fieldset className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          <legend className="sr-only">What are you adding?</legend>
          <TypeButton active={type === 'SHUL'} onClick={() => setType('SHUL')}>
            A shul
          </TypeButton>
          <TypeButton active={type === 'MAGGID_SHIUR'} onClick={() => setType('MAGGID_SHIUR')}>
            Myself, as a maggid shiur
          </TypeButton>
        </fieldset>

        <Field label={type === 'SHUL' ? 'Shul name' : 'Your name, as it should show'}>
          <input
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={
              type === 'SHUL' ? 'e.g. Congregation Beth Aaron' : 'e.g. Rabbi Dovid Cohen'
            }
            className={FIELD}
          />
        </Field>

        {type === 'SHUL' ? (
          // A div, not a Field label: the address box has its own label.
          <div className="space-y-1 text-sm">
            <p className="font-medium">Address</p>
            {HAS_MAPS_KEY ? (
              <LocationSearch
                near={DEFAULT_LOCATION}
                placeholder="Start typing the address, then pick it"
                onSelect={(picked) =>
                  setPlace({ address: picked.label, lat: picked.lat, lng: picked.lng })
                }
              />
            ) : (
              <ErrorBox message="Adding a shul needs a Google Maps key, to find where it is." />
            )}
            {place ? (
              <p className="text-xs text-slate-500">Pin goes at: {place.address}</p>
            ) : (
              tried && (
                <p className="text-red-600 dark:text-red-400">
                  Pick the address from the suggestions, so the shul gets a pin on the map.
                </p>
              )
            )}
          </div>
        ) : (
          <Field label="About you (optional)">
            <textarea
              maxLength={2000}
              rows={3}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              className={FIELD}
            />
          </Field>
        )}

        <Field label="How can a moderator check it's real?">
          <input
            required
            minLength={5}
            maxLength={200}
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            placeholder="Phone number, official email or website"
            className={FIELD}
          />
        </Field>

        <ErrorBox message={send.error ? messageFor(send.error) : null} />
        <button type="submit" disabled={send.isPending} className={BUTTON}>
          {send.isPending ? 'Sending…' : 'Send for approval'}
        </button>
      </form>
    </AuthShell>
  );
}

function TypeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${
        active
          ? 'bg-white shadow-sm dark:bg-slate-800'
          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
      }`}
    >
      {children}
    </button>
  );
}
