// Integration tests target a fresh, isolated demo-mineguard emulator only.
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  collection,
  getDocFromServer,
  getDocsFromServer,
  writeBatch,
  setDoc,
  deleteDoc,
  serverTimestamp,
  terminate,
  setLogLevel,
} from 'firebase/firestore';
import { fixtures, names, password } from './emulator-fixtures.mjs';
const users = await fixtures();
const app = initializeApp({ projectId: 'demo-mineguard', apiKey: 'demo-key', appId: 'demo-test' });
const auth = getAuth(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const db = getFirestore(app);
connectFirestoreEmulator(db, '127.0.0.1', 8080);
setLogLevel('error');
const rows = collection(db, 'mgRows');
const at = (k) => doc(rows, k);
const read = () => getDocsFromServer(rows);
const profile = (role) => doc(db, 'users', users[role].localId);
const login = (role) => signInWithEmailAndPassword(auth, role + '@mineguard.demo', password);
const deny = async (label, task) => {
  await assert.rejects(task, { code: 'permission-denied' }, label);
  console.log('Blocked', label);
};
function submit(role, rev, status = 'Pending Review', options = {}) {
  const base = { by: users[role].localId, role, name: names[role], at: serverTimestamp(), ...options };
  const key = 'complianceRecords_test';
  const event = 'event_test_' + rev;
  const kind = 'complianceRecords';
  const id = 'test';
  const batch = writeBatch(db);
  batch.set(at(key), {
    ...base,
    kind,
    event,
    rev,
    data: { id, title: 'Sample filing', status, documentIds: [] },
  });
  batch.set(at(event), {
    ...base,
    kind: 'event',
    rev,
    key,
    info: {
      kind,
      id,
      before: rev === 1 ? '' : 'Pending Review',
      after: status,
      action: 'COMPLIANCE_UPDATED',
      details: 'Example',
    },
  });
  return batch.commit();
}
try {
  await deny('anonymous read', read());
  await login('visitor');
  await deny('unassigned login', read());
  await deny('self-provisioning', setDoc(profile('visitor'), { role: 'admin' }));
  await login('safety');
  assert.equal((await getDocFromServer(profile('safety'))).data().role, 'safety');
  await deny('other account profile', getDocFromServer(profile('admin')));
  await deny('self-promotion', setDoc(profile('safety'), { role: 'admin' }));
  await deny(
    'initialize as safety officer',
    setDoc(at('network'), {
      kind: 'network',
      by: users.safety.localId,
      role: 'safety',
      name: names.safety,
      at: serverTimestamp(),
      history: [],
      rev: 1,
      offset: 0,
    }),
  );
  await deny('forged actor', submit('safety', 1, 'Pending Review', { by: users.admin.localId }));
  await deny(
    'missing event',
    setDoc(at('complianceRecords_test'), {
      kind: 'complianceRecords',
      by: users.safety.localId,
      role: 'safety',
      name: names.safety,
      at: serverTimestamp(),
      event: 'event_test_1',
      rev: 1,
      data: { id: 'test', title: 'Sample filing', status: 'Pending Review', documentIds: [] },
    }),
  );
  await submit('safety', 1);
  await deny('self-approval', submit('safety', 2, 'Compliant'));
  await login('manager');
  await deny('manager approval', submit('manager', 2, 'Compliant'));
  await login('regulator');
  await submit('regulator', 2, 'Compliant');
  assert.equal((await getDocFromServer(at('complianceRecords_test'))).data().data.status, 'Compliant');
  await login('admin');
  await deny('delete audit', deleteDoc(at('event_test_1')));
  await deny('overwrite audit', setDoc(at('event_test_2'), { details: 'Modified' }, { merge: true }));
  await deny('stale revision', submit('admin', 2, 'Non-Compliant'));
  await signOut(auth);
  await deny('signed-out read', read());
  console.log('Firestore permissions passed');
} finally {
  await terminate(db);
  await deleteApp(app);
}
