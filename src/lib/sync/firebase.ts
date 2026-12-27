import { initializeApp, type FirebaseOptions } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  doc,
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { readRevision } from "./data";
import type { Cloud } from "./session";

export function firebaseClient(config: FirebaseOptions) {
  const app = initializeApp(config, "table-tools");
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });

  function cloud(user: User): Cloud {
    const db = getFirestore(app);
    const ref = doc(db, "players", user.uid);
    return {
      watch(receive, fail, usingCache) {
        return onSnapshot(
          ref,
          { includeMetadataChanges: true },
          (snapshot) => {
            if (snapshot.metadata.hasPendingWrites) return;
            if (snapshot.metadata.fromCache) return usingCache();
            try {
              receive(snapshot.exists() ? readRevision(snapshot.data()) : null);
            } catch (error) {
              fail(error);
            }
          },
          fail,
        );
      },
      async commit(expected, data) {
        if (new TextEncoder().encode(JSON.stringify(data)).byteLength > 995_000) {
          throw new Error("Save is too large");
        }
        return runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          const current = snapshot.exists() ? readRevision(snapshot.data()) : null;
          if ((current?.revision ?? 0) !== expected) {
            if (!current) throw new Error("Cloud save removed");
            return { saved: false, latest: current };
          }
          const latest = { revision: expected + 1, data };
          transaction.set(ref, { ...latest, schema: 1, updatedAt: serverTimestamp() });
          return { saved: true, latest };
        });
      },
    };
  }

  return {
    async login() {
      const google = new GoogleAuthProvider();
      google.setCustomParameters({ prompt: "select_account" });
      return (await signInWithPopup(auth, google)).user;
    },
    logout: () => signOut(auth),
    observe: (listen: (user: User | null) => void) => onAuthStateChanged(auth, listen),
    cloud,
  };
}
