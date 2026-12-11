import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User as FirebaseUser } from "firebase/auth";
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type { Cabinet, ProjectInfo, Settings } from "../types";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const signOutFirebase = () => signOut(auth);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

/** Recursively strip undefined properties so Firestore never rejects optional map fields */
function cleanFirestoreValue<T>(val: T): T {
  if (val === null || typeof val !== "object") return val;
  if (Array.isArray(val)) {
    return val.map((v) => (v === undefined ? null : cleanFirestoreValue(v))) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = cleanFirestoreValue(v);
    }
  }
  return out as T;
}

const sanitizeId = (raw: string) => raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120) || "item";

export async function ensureUserProfileDoc(user: FirebaseUser): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const existingSnap = await getDocs(query(collection(db, "users", user.uid, "projects"), limit(1))).catch(() => null);
    void existingSnap;
    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split("@")[0] || "Designer").slice(0, 80),
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };
    if (user.email) payload.email = user.email.slice(0, 160);
    await setDoc(ref, payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudProjectSummary {
  id: string;
  name: string;
  status: string;
  clientName?: string;
  cabinetCount: number;
}

export async function saveProjectToCloud(
  user: FirebaseUser,
  projectIdRaw: string,
  project: ProjectInfo,
  cabinets: Cabinet[],
  settings: Settings,
): Promise<string> {
  const projectId = sanitizeId(projectIdRaw);
  const projectPath = `users/${user.uid}/projects/${projectId}`;
  try {
    await ensureUserProfileDoc(user);
    const projectRef = doc(db, "users", user.uid, "projects", projectId);
    const projectPayload: Record<string, unknown> = {
      ownerUid: user.uid,
      name: (project.name || "Untitled Project").slice(0, 120),
      status: ["draft", "quoted", "released", "manufacturing"].includes(project.status) ? project.status : "draft",
      cabinetCount: cabinets.length,
      settings: cleanFirestoreValue(settings),
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };
    if (project.notes) projectPayload.notes = project.notes.slice(0, 2000);
    if (project.room) projectPayload.room = cleanFirestoreValue(project.room);

    await setDoc(projectRef, projectPayload, { merge: true });

    const batch = writeBatch(db);
    for (const cab of cabinets.slice(0, 100)) {
      const cabId = sanitizeId(cab.id);
      const cabRef = doc(db, "users", user.uid, "projects", projectId, "cabinets", cabId);
      batch.set(
        cabRef,
        {
          ownerUid: user.uid,
          projectId,
          name: (cab.name || "Cabinet").slice(0, 80),
          type: (cab.type || "base").slice(0, 40),
          width: Math.max(50, Math.min(10000, Number(cab.width) || 600)),
          height: Math.max(50, Math.min(10000, Number(cab.height) || 720)),
          depth: Math.max(50, Math.min(10000, Number(cab.depth) || 560)),
          qty: Math.max(1, Math.min(500, Math.round(Number(cab.qty) || 1))),
          spec: cleanFirestoreValue(cab),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, projectPath);
  }
}

export async function listCloudProjects(user: FirebaseUser): Promise<CloudProjectSummary[]> {
  const path = `users/${user.uid}/projects`;
  try {
    const q = query(collection(db, "users", user.uid, "projects"), orderBy("updatedAt", "desc"), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || "Untitled"),
        status: String(data.status || "draft"),
        clientName: typeof data.clientName === "string" ? data.clientName : undefined,
        cabinetCount: Number(data.cabinetCount || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadProjectFromCloud(
  user: FirebaseUser,
  projectId: string,
): Promise<{ project: Partial<ProjectInfo>; settings: Partial<Settings>; cabinets: Cabinet[] } | null> {
  const path = `users/${user.uid}/projects/${projectId}`;
  try {
    const projSnap = await getDocFromServer(doc(db, "users", user.uid, "projects", projectId));
    if (!projSnap.exists()) return null;
    const data = projSnap.data();
    const cabSnap = await getDocs(
      query(collection(db, "users", user.uid, "projects", projectId, "cabinets"), limit(200)),
    );
    const cabinets = cabSnap.docs.map((d) => d.data().spec as Cabinet).filter(Boolean);
    return {
      project: {
        name: String(data.name || "Untitled Project"),
        status: (data.status as ProjectInfo["status"]) || "draft",
        notes: typeof data.notes === "string" ? data.notes : "",
        room: data.room as ProjectInfo["room"] | undefined,
      },
      settings: (data.settings as Partial<Settings>) ?? {},
      cabinets,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export type ShopLabelStage = "pending" | "cut" | "banded" | "drilled" | "assembled";

export async function saveShopLabelStage(
  user: FirebaseUser,
  projectIdRaw: string,
  partKey: string,
  stage: ShopLabelStage,
): Promise<void> {
  const projectId = sanitizeId(projectIdRaw);
  const labelId = sanitizeId(partKey);
  const path = `users/${user.uid}/projects/${projectId}/shopLabels/${labelId}`;
  try {
    await setDoc(
      doc(db, "users", user.uid, "projects", projectId, "shopLabels", labelId),
      {
        ownerUid: user.uid,
        projectId,
        partKey: partKey.slice(0, 160),
        stage,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listShopLabelStages(
  user: FirebaseUser,
  projectIdRaw: string,
): Promise<Record<string, ShopLabelStage>> {
  const projectId = sanitizeId(projectIdRaw);
  const path = `users/${user.uid}/projects/${projectId}/shopLabels`;
  try {
    const snap = await getDocs(query(collection(db, "users", user.uid, "projects", projectId, "shopLabels"), limit(200)));
    const out: Record<string, ShopLabelStage> = {};
    snap.docs.forEach((d) => {
      const data = d.data();
      if (typeof data.partKey === "string" && typeof data.stage === "string") {
        out[data.partKey] = data.stage as ShopLabelStage;
      }
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
