const st = window.__FAKE; let cb = null;
export const getAuth = () => ({});
export const setPersistence = () => Promise.resolve();
export const browserLocalPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
export const onAuthStateChanged = (a, f) => { cb = f; setTimeout(() => f(st.user), 0); return () => {}; };
export const signInWithPopup = async () => { st.user = {email: 'mihon@example.com', displayName: 'Mihon Taro', providerData: [{providerId: 'google.com'}]}; cb(st.user); };
export const signOut = async () => { st.user = null; cb(null); };
