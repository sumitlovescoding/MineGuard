import { useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  CloudSession,
  initialFor,
  initializeNetwork,
  localMode,
  roles,
  mode,
  type Profile,
} from '../services/cloud';
import { createSeedState } from '../data/seedData';
import { localPersistenceService } from '../services/storageService';
import { AppProvider } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';
import type { AppState } from '../types/models';
import { LoginPage } from '../pages/LoginPage';
import { btnAccent, btnSecondary } from './EditorialPrimitives';

export function SessionGate({ children }: { children: ReactNode }) {
  const [session, open] = useState<{ initial: AppState; cloud?: CloudSession }>();
  const [phase, set] = useState('loading');
  const [busy, lock] = useState(false);
  const [message, info] = useState('');
  useEffect(() => {
    if (localMode) {
      localPersistenceService
        .loadState()
        .then((s) => {
          open({ initial: s ?? createSeedState() });
          set('ready');
        })
        .catch(() => set('storage'));
      return;
    }
    let stop = () => {},
      generation = 0;
    const unsub = onAuthStateChanged(auth, (user) => {
      stop();
      const ticket = ++generation;
      open(undefined);
      info('');
      set(user ? 'loading' : 'login');
      if (!user) return;
      let last = '';
      stop = onSnapshot(
        doc(db, 'users', user.uid),
        { includeMetadataChanges: true },
        async (snap) => {
          if (ticket !== generation) return;
          if (snap.metadata.fromCache && navigator.onLine && !last) return;
          const raw = snap.data();
          if (
            !raw ||
            !Object.prototype.hasOwnProperty.call(roles, raw.role) ||
            !raw.name ||
            raw.email !== user.email
          ) {
            last = '';
            open(undefined);
            set('unassigned');
            return;
          }
          const fingerprint = JSON.stringify(raw);
          if (last === fingerprint) return;
          last = fingerprint;
          const p = { ...raw, uid: user.uid } as Profile;
          try {
            const { s, local } = await initialFor(p);
            if (ticket !== generation || last !== fingerprint) return;
            open({ initial: s, cloud: new CloudSession(p, local) });
            set('ready');
          } catch {
            set('storage');
          }
        },
        (e) => set(e.code),
      );
    });
    return () => {
      generation++;
      stop();
      unsub();
    };
  }, []);
  if (phase === 'login') return <LoginPage />;
  if (phase === 'ready' && session)
    return (
      <AppProvider
        key={session.cloud ? JSON.stringify(session.cloud.profile) : 'local'}
        {...session}
        onFatal={set}
      >
        {children}
      </AppProvider>
    );
  const admin = session?.cloud?.isAdmin;
  const intro = phase === 'initialize';
  return (
    <div className="min-h-screen grid place-items-center p-5 bg-carbon">
      <section className="panel max-w-lg space-y-5">
        <BrandLogo />
        <h1 className="text-4xl font-bold uppercase">
          {phase === 'loading'
            ? 'Checking access…'
            : intro
              ? 'Set up the network'
              : phase === 'unassigned'
                ? 'Profile required'
                : 'Connection needs attention'}
        </h1>
        <p className="info">
          {phase === 'loading'
            ? 'Opening your workspace. If the network is unavailable, use local practice.'
            : intro
              ? admin
                ? 'Initialize the five fictional mines and their example records once. Other signed-in users will see the same data.'
                : 'Have the corporate admin initialize the network, then retry.'
              : phase === 'unassigned'
                ? 'Ask the project owner to add your UID to the users collection with the correct name, email and role.'
                : phase === 'storage'
                  ? 'Enable IndexedDB and reload.'
                  : 'Check connectivity and publish the included firestore.rules in Firebase. Code · ' +
                    phase}
        </p>
        {auth.currentUser && (
          <p className="font-mono text-xs break-all">
            {auth.currentUser.email}
            <br />
            UID · {auth.currentUser.uid}
          </p>
        )}
        {message && (
          <p role="alert" className="text-critical text-sm">
            {message}
          </p>
        )}
        <div className="buttons">
          {intro && admin && (
            <button
              disabled={busy}
              className={btnAccent}
              onClick={async () => {
                lock(true);
                try {
                  await initializeNetwork(session.cloud!.profile);
                  location.reload();
                } catch (e) {
                  info('Initialization failed. Check Firestore rules and retry. ' + String(e));
                  lock(false);
                }
              }}
            >
              {busy ? 'Initializing…' : 'Initialize network'}
            </button>
          )}
          <button className={btnSecondary} onClick={() => location.reload()}>
            Retry
          </button>
          {auth.currentUser && (
            <button className={btnSecondary} onClick={() => signOut(auth)}>
              Sign out
            </button>
          )}
          <button className="link" onClick={() => mode(true)}>
            Local practice
          </button>
        </div>
      </section>
    </div>
  );
}
