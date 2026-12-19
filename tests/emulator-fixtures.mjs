// Only provisions the demo project on loopback. Never send fixtures to a live project.
export const firestore = 'http://127.0.0.1:8080/v1/projects/demo-mineguard/databases/(default)/documents';
export const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
export const names = {
  admin: 'Anita Rao',
  manager: 'Vikram Sethi',
  safety: 'Meera Das',
  regulator: 'R. Khanna',
  visitor: 'Visitor',
};
export const password = 'local-fixture-92';
export async function fixtures() {
  const accounts = {};
  for (const [role, name] of Object.entries(names)) {
    const email = role + '@mineguard.demo';
    let result;
    for (const method of ['signUp', 'signInWithPassword']) {
      const res = await fetch(authUrl + method + '?key=demo-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      });
      result = await res.json();
      if (result.idToken) break;
    }
    if (!result.idToken) throw Error('Auth emulator fixture failed');
    if (role !== 'visitor') {
      const res = await fetch(firestore + '/users/' + result.localId, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
        body: JSON.stringify({
          fields: { role: { stringValue: role }, email: { stringValue: email }, name: { stringValue: name } },
        }),
      });
      if (!res.ok) throw Error(await res.text());
    }
    accounts[role] = result;
  }
  return accounts;
}
