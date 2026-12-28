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
  collection,
  writeBatch,
  doc,
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { cloudData, readRevision } from "./data";
import type { Cloud } from "./session";
import { syncJournal, type JournalStatus } from "./journalSync";
import { checkedEntry } from "./journal";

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
        const encoded = cloudData(data);
        if (new TextEncoder().encode(JSON.stringify(encoded)).byteLength > 995_000) {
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
          transaction.set(ref, {
            revision: latest.revision,
            data: encoded,
            schema: 1,
            updatedAt: serverTimestamp(),
          });
          return { saved: true, latest };
        });
      },
    };
  }

  return {
    journal(user: User, report: (status: JournalStatus) => void) {
      const db = getFirestore(app);
      const ref = collection(db, "players", user.uid, "journal");
      return syncJournal(
        {
          listen(receive, fail) {
            return onSnapshot(
              ref,
              { includeMetadataChanges: true },
              (snapshot) => {
                if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites)
                  return;
                try {
                  receive(snapshot.docs.map((row) => checkedEntry(row.data())));
                } catch {
                  fail();
                }
              },
              fail,
            );
          },
          async write(add, remove) {
            const batch = writeBatch(db);
            for (const entry of add)
              batch.set(
                doc(ref, entry.id),
                entry.kind === "save" ? { ...entry, data: cloudData(entry.data) } : entry,
              );
            for (const id of remove) batch.delete(doc(ref, id));
            await batch.commit();
          },
        },
        report,
      );
    },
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
